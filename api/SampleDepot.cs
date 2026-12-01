using Microsoft.EntityFrameworkCore;

namespace Abasto;

public static class SampleDepot
{
    public static readonly string[] Categories = ["Embalaje", "Protección", "Etiquetado", "Almacenaje"];
    public static readonly string[] Units = ["unidad", "caja", "rollo", "par", "paquete"];
    public static readonly string[] Suppliers = ["Litoral Embalajes", "Suministros del Sur", "Depósitos Andinos", "Taller Norte"];

    public static async Task Open(InventoryDb db, Guid depotId)
    {
        if (await db.Depots.AnyAsync(x => x.Id == depotId)) return;

        var today = DateTime.UtcNow;
        db.Depots.Add(new Depot { Id = depotId, Created = today });
        var catalogue = new (string Sku, string Name, int Category, int Unit, int Initial, int Minimum)[] {
            ("EMB-001", "Caja corrugada mediana", 0, 0, 12, 30),
            ("EMB-002", "Cinta de embalaje 48 mm", 0, 2, 7, 12),
            ("PRO-001", "Guantes de descarne", 1, 3, 0, 8),
            ("ETQ-001", "Etiquetas térmicas 100 × 50", 2, 2, 18, 10),
            ("ALM-001", "Contenedor apilable 24 L", 3, 0, 16, 8),
            ("EMB-003", "Film stretch transparente", 0, 2, 16, 12),
            ("PRO-002", "Antiparras transparentes", 1, 0, 14, 5),
            ("ETQ-002", "Rótulos frágil autoadhesivos", 2, 4, 24, 10),
            ("ALM-002", "Bandeja organizadora", 3, 0, 9, 6),
            ("EMB-004", "Sobre acolchado kraft", 0, 4, 22, 10),
            ("PRO-003", "Chaleco reflectivo", 1, 0, 3, 6),
            ("ALM-003", "Precinto de nylon 20 cm", 3, 4, 40, 12)
        };
        var products = catalogue.Select(x => new Product {
            DepotId = depotId, Sku = x.Sku, Name = x.Name, Category = Categories[x.Category],
            Unit = Units[x.Unit], Stock = x.Initial, Minimum = x.Minimum
        }).ToArray();
        db.Products.AddRange(products);
        foreach (var product in products.Where(p => p.Stock > 0))
            db.Movements.Add(new Movement { DepotId = depotId, ProductId = product.Id, Occurred = today.AddDays(-12),
                Kind = "opening", Units = product.Stock, Reference = "Inventario inicial" });

        AddOrder(101, 0, 7, 4, [(3, 8, 8), (5, 12, 12)]);
        AddOrder(102, 1, 4, 1, [(1, 20, 3), (2, 12, 0)]);
        AddOrder(103, 0, 2, 0, [(0, 40, 0), (9, 10, 0)]);
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException)
        {
            db.ChangeTracker.Clear();
            if (!await db.Depots.AnyAsync(x => x.Id == depotId)) throw;
        }

        void AddOrder(int number, int supplier, int days, int receivedDays, (int Index, int Qty, int Received)[] items)
        {
            var order = new Purchase { DepotId = depotId, Number = number, Supplier = Suppliers[supplier], Created = today.AddDays(-days) };
            var receipt = Guid.NewGuid();
            foreach (var item in items)
            {
                var product = products[item.Index];
                order.Lines.Add(new PurchaseLine { ProductId = product.Id, Quantity = item.Qty, Received = item.Received });
                if (item.Received == 0) continue;
                product.Stock += item.Received;
                db.Movements.Add(new Movement { DepotId = depotId, ProductId = product.Id, PurchaseId = order.Id,
                    ReceiptId = receipt, Occurred = today.AddDays(-receivedDays), Kind = "receipt", Units = item.Received,
                    Reference = $"REM-{number + 1700}" });
            }
            db.Purchases.Add(order);
        }
    }
}
