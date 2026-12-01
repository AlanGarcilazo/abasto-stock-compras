using Microsoft.EntityFrameworkCore;

namespace Abasto;

public sealed class Depot
{
    public Guid Id { get; set; }
    public DateTime Created { get; set; }
    public int Revision { get; set; }
}

public sealed class Product
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid DepotId { get; set; }
    public string Sku { get; set; } = "";
    public string Name { get; set; } = "";
    public string Category { get; set; } = "";
    public string Unit { get; set; } = "";
    public int Stock { get; set; }
    public int Minimum { get; set; }
}

public sealed class Purchase
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid DepotId { get; set; }
    public int Number { get; set; }
    public string Supplier { get; set; } = "";
    public DateTime Created { get; set; }
    public List<PurchaseLine> Lines { get; set; } = [];
}

public sealed class PurchaseLine
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid PurchaseId { get; set; }
    public Guid ProductId { get; set; }
    public int Quantity { get; set; }
    public int Received { get; set; }
}

public sealed class Movement
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid DepotId { get; set; }
    public Guid ProductId { get; set; }
    public Guid? PurchaseId { get; set; }
    public Guid? ReceiptId { get; set; }
    public DateTime Occurred { get; set; }
    public string Kind { get; set; } = "";
    public int Units { get; set; }
    public string Reference { get; set; } = "";
}

public sealed class SavedCommand
{
    public Guid DepotId { get; set; }
    public Guid Id { get; set; }
    public string Fingerprint { get; set; } = "";
    public Guid ResultId { get; set; }
}

public sealed class InventoryDb(DbContextOptions<InventoryDb> options) : DbContext(options)
{
    public DbSet<Depot> Depots => Set<Depot>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<Purchase> Purchases => Set<Purchase>();
    public DbSet<PurchaseLine> Lines => Set<PurchaseLine>();
    public DbSet<Movement> Movements => Set<Movement>();
    public DbSet<SavedCommand> Commands => Set<SavedCommand>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        var product = model.Entity<Product>();
        product.ToTable("Products", table => table.HasCheckConstraint("CK_Products_Units", "\"Stock\" >= 0 AND \"Minimum\" >= 0"));
        product.Property(p => p.Sku).HasMaxLength(24);
        product.Property(p => p.Name).HasMaxLength(90);
        product.Property(p => p.Unit).HasMaxLength(16);
        product.Property(p => p.Category).HasMaxLength(40);
        product.HasIndex(p => new { p.DepotId, p.Sku }).IsUnique();
        product.HasOne<Depot>().WithMany().HasForeignKey(p => p.DepotId);

        var purchase = model.Entity<Purchase>();
        purchase.Property(p => p.Supplier).HasMaxLength(80);
        purchase.HasIndex(p => new { p.DepotId, p.Number }).IsUnique();
        purchase.HasOne<Depot>().WithMany().HasForeignKey(p => p.DepotId);
        purchase.HasMany(p => p.Lines).WithOne().HasForeignKey(l => l.PurchaseId);
        var line = model.Entity<PurchaseLine>();
        line.ToTable("Lines", table => table.HasCheckConstraint("CK_Lines_Units", "\"Quantity\" > 0 AND \"Received\" BETWEEN 0 AND \"Quantity\""));
        line.HasIndex(l => new { l.PurchaseId, l.ProductId }).IsUnique();
        line.HasOne<Product>().WithMany().HasForeignKey(l => l.ProductId).OnDelete(DeleteBehavior.Restrict);

        var move = model.Entity<Movement>();
        move.Property(x => x.Reference).HasMaxLength(80);
        move.Property(x => x.Kind).HasMaxLength(16);
        move.HasIndex(x => new { x.DepotId, x.Occurred });
        move.HasOne<Depot>().WithMany().HasForeignKey(x => x.DepotId);
        move.HasOne<Product>().WithMany().HasForeignKey(x => x.ProductId).OnDelete(DeleteBehavior.Restrict);
        move.HasOne<Purchase>().WithMany().HasForeignKey(x => x.PurchaseId).OnDelete(DeleteBehavior.Restrict);

        var command = model.Entity<SavedCommand>();
        command.HasKey(x => new { x.DepotId, x.Id });
        command.Property(x => x.Fingerprint).HasMaxLength(64);
        command.HasOne<Depot>().WithMany().HasForeignKey(x => x.DepotId);
    }
}
