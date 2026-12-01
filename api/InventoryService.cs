using System.Data;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace Abasto;

public sealed record AddProduct(string? Sku, string? Name, string? Category, string? Unit, int Opening, int Minimum);
public sealed record ItemQuantity(Guid ProductId, int Quantity);
public sealed record AddPurchase(string? Supplier, ItemQuantity[]? Items);
public sealed record AddReceipt(string? Reference, ItemQuantity[]? Items);
public sealed record Outcome(Guid Id, bool Replayed);
public sealed class InventoryError(string message, int status = 400) : Exception(message)
{
    public int Status { get; } = status;
}

public sealed class InventoryService(InventoryDb db)
{
    private static string Field(string? value, int max, string label)
    {
        var output = value?.Trim() ?? "";
        if (output.Length == 0 || output.Length > max)
            throw new InventoryError($"Revisá {label}. Se admiten entre 1 y {max} caracteres.");
        return output;
    }

    private static Dictionary<Guid, int> Quantities(ItemQuantity[]? items)
    {
        if (items is null || items.Length is 0 or > 40)
            throw new InventoryError("Elegí entre 1 y 40 productos.");
        var values = new Dictionary<Guid, int>();
        foreach (var item in items)
        {
            if (item is null || item.ProductId == Guid.Empty || item.Quantity is < 1 or > 100000 ||
                !values.TryAdd(item.ProductId, item.Quantity))
                throw new InventoryError("Cada producto debe aparecer una vez y tener entre 1 y 100.000 unidades.");
        }
        return values;
    }

    public async Task<object> Snapshot(Guid depot)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead);
        if (!await db.Depots.AnyAsync(x => x.Id == depot)) throw new InventoryError("Abrí el depósito para continuar.", 404);
        var products = await db.Products.AsNoTracking().Where(p => p.DepotId == depot).OrderBy(p => p.Sku).ToListAsync();
        var orders = await db.Purchases.AsNoTracking().Where(o => o.DepotId == depot).Include(o => o.Lines)
            .OrderByDescending(o => o.Number).ToListAsync();
        var moves = await db.Movements.AsNoTracking().Where(m => m.DepotId == depot)
            .OrderByDescending(m => m.Occurred).ThenBy(m => m.Id).ToListAsync();
        await tx.CommitAsync();

        return new {
            products = products.Select(p => new { p.Id, p.Sku, p.Name, p.Unit, p.Category, p.Stock, p.Minimum }),
            orders = orders.Select(o => new { o.Id, o.Number, o.Supplier, created = Utc(o.Created),
                lines = o.Lines.OrderBy(l => l.ProductId).Select(l => new { l.ProductId, l.Quantity, l.Received }) }),
            movements = moves.Select(m => new { m.Id, m.ProductId, m.PurchaseId, m.ReceiptId, m.Kind, m.Units,
                occurred = Utc(m.Occurred), m.Reference }),
            categories = SampleDepot.Categories, units = SampleDepot.Units,
            suppliers = SampleDepot.Suppliers.Concat(orders.Select(o => o.Supplier)).Distinct().Order()
        };
    }

    private static DateTime Utc(DateTime date) => DateTime.SpecifyKind(date, DateTimeKind.Utc);

    public async Task<Outcome> Write<T>(Guid depot, Guid key, string operation, T input, Func<Task<Guid>> action)
    {
        var fingerprint = Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new { operation, input })));
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted);
        // A writer owns this depot row until commit. Other depots remain usable.
        var changed = await db.Depots.Where(x => x.Id == depot)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.Revision, x => x.Revision + 1));
        if (changed == 0) throw new InventoryError("El depósito no existe.", 404);
        var previous = await db.Commands.FindAsync(depot, key);
        if (previous is not null)
        {
            if (previous.Fingerprint != fingerprint) throw new InventoryError("La operación ya se usó con otros datos.", 409);
            await tx.RollbackAsync();
            return new Outcome(previous.ResultId, true);
        }
        if (await db.Commands.CountAsync(x => x.DepotId == depot) >= 1000)
            throw new InventoryError("Este depósito de demostración alcanzó el límite de operaciones.", 409);
        var id = await action();
        db.Commands.Add(new SavedCommand { DepotId = depot, Id = key, Fingerprint = fingerprint, ResultId = id });
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return new Outcome(id, false);
    }

    public async Task<Guid> Product(Guid depot, AddProduct input)
    {
        var sku = Field(input.Sku, 24, "el SKU").ToUpperInvariant();
        var name = Field(input.Name, 90, "el nombre");
        if (!System.Text.RegularExpressions.Regex.IsMatch(sku, "^[A-Z0-9][A-Z0-9._-]*$"))
            throw new InventoryError("El SKU admite letras, números, puntos, guiones y guiones bajos.");
        if (input.Opening is < 0 or > 100000 || input.Minimum is < 0 or > 100000)
            throw new InventoryError("El stock inicial y el mínimo deben estar entre 0 y 100.000.");
        if (!SampleDepot.Categories.Contains(input.Category) || !SampleDepot.Units.Contains(input.Unit))
            throw new InventoryError("Elegí una categoría y una unidad de la lista.");
        if (await db.Products.AnyAsync(p => p.DepotId == depot && p.Sku == sku))
            throw new InventoryError("Ya hay un producto con ese SKU.", 409);
        var p = new Product { DepotId = depot, Sku = sku, Name = name, Category = input.Category!, Unit = input.Unit!,
            Stock = input.Opening, Minimum = input.Minimum };
        db.Products.Add(p);
        if (p.Stock > 0) db.Movements.Add(new Movement { DepotId = depot, ProductId = p.Id,
            Occurred = DateTime.UtcNow, Kind = "opening", Units = p.Stock, Reference = "Alta de producto" });
        return p.Id;
    }

    public async Task<Guid> Purchase(Guid depot, AddPurchase input)
    {
        var supplier = Field(input.Supplier, 80, "el proveedor");
        var values = Quantities(input.Items);
        var ids = values.Keys.ToArray();
        var count = await db.Products.CountAsync(p => p.DepotId == depot && ids.Contains(p.Id));
        if (count != ids.Length) throw new InventoryError("Uno de los productos no pertenece al depósito.");
        var last = await db.Purchases.Where(o => o.DepotId == depot).MaxAsync(o => (int?)o.Number) ?? 100;
        var order = new Purchase { DepotId = depot, Number = last + 1, Supplier = supplier, Created = DateTime.UtcNow,
            Lines = values.Select(v => new PurchaseLine { ProductId = v.Key, Quantity = v.Value }).ToList() };
        db.Purchases.Add(order);
        return order.Id;
    }

    public async Task<Guid> Receive(Guid depot, Guid orderId, AddReceipt input)
    {
        var reference = Field(input.Reference, 80, "el remito");
        var values = Quantities(input.Items);
        var order = await db.Purchases.Include(o => o.Lines).SingleOrDefaultAsync(o => o.DepotId == depot && o.Id == orderId)
            ?? throw new InventoryError("La orden no existe en este depósito.", 404);
        var lines = order.Lines.ToDictionary(l => l.ProductId);
        foreach (var (id, units) in values)
            if (!lines.TryGetValue(id, out var line) || units > line.Quantity - line.Received)
                throw new InventoryError("La cantidad supera el saldo pendiente de la orden o el producto no figura en ella.", 409);

        var ids = values.Keys.ToArray();
        var products = await db.Products.Where(p => p.DepotId == depot && ids.Contains(p.Id)).ToDictionaryAsync(p => p.Id);
        var receipt = Guid.NewGuid();
        var now = DateTime.UtcNow;
        foreach (var (id, units) in values)
        {
            lines[id].Received += units;
            products[id].Stock += units;
            db.Movements.Add(new Movement { DepotId = depot, ProductId = id, PurchaseId = order.Id, ReceiptId = receipt,
                Occurred = now, Kind = "receipt", Units = units, Reference = reference });
        }
        return receipt;
    }
}
