using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Abasto.Migrations;

[DbContext(typeof(InventoryDb))]
[Migration("202612010001_InitialInventory")]
public sealed class InitialInventory : Migration
{
    protected override void Up(MigrationBuilder mb)
    {
        mb.CreateTable("Depots", t => new {
            Id = t.Column<Guid>(nullable: false), Created = t.Column<DateTime>(nullable: false),
            Revision = t.Column<int>(nullable: false)
        }, constraints: c => c.PrimaryKey("PK_Depots", x => x.Id));

        mb.CreateTable("Products", t => new {
            Id = t.Column<Guid>(nullable: false), DepotId = t.Column<Guid>(nullable: false),
            Sku = t.Column<string>(maxLength: 24, nullable: false), Name = t.Column<string>(maxLength: 90, nullable: false),
            Category = t.Column<string>(maxLength: 40, nullable: false), Unit = t.Column<string>(maxLength: 16, nullable: false),
            Stock = t.Column<int>(nullable: false), Minimum = t.Column<int>(nullable: false)
        }, constraints: c => {
            c.PrimaryKey("PK_Products", x => x.Id);
            c.ForeignKey("FK_Products_Depots", x => x.DepotId, "Depots", "Id", onDelete: ReferentialAction.Cascade);
            c.CheckConstraint("CK_Products_Units", "\"Stock\" >= 0 AND \"Minimum\" >= 0");
        });
        mb.CreateIndex("IX_Products_DepotId_Sku", "Products", new[] { "DepotId", "Sku" }, unique: true);

        mb.CreateTable("Purchases", t => new {
            Id = t.Column<Guid>(nullable: false), DepotId = t.Column<Guid>(nullable: false),
            Number = t.Column<int>(nullable: false), Supplier = t.Column<string>(maxLength: 80, nullable: false),
            Created = t.Column<DateTime>(nullable: false)
        }, constraints: c => {
            c.PrimaryKey("PK_Purchases", x => x.Id);
            c.ForeignKey("FK_Purchases_Depots", x => x.DepotId, "Depots", "Id", onDelete: ReferentialAction.Cascade);
        });
        mb.CreateIndex("IX_Purchases_DepotId_Number", "Purchases", new[] { "DepotId", "Number" }, unique: true);

        mb.CreateTable("Lines", t => new {
            Id = t.Column<Guid>(nullable: false), PurchaseId = t.Column<Guid>(nullable: false),
            ProductId = t.Column<Guid>(nullable: false), Quantity = t.Column<int>(nullable: false),
            Received = t.Column<int>(nullable: false)
        }, constraints: c => {
            c.PrimaryKey("PK_Lines", x => x.Id);
            c.ForeignKey("FK_Lines_Purchases", x => x.PurchaseId, "Purchases", "Id", onDelete: ReferentialAction.Cascade);
            c.ForeignKey("FK_Lines_Products", x => x.ProductId, "Products", "Id");
            c.CheckConstraint("CK_Lines_Units", "\"Quantity\" > 0 AND \"Received\" BETWEEN 0 AND \"Quantity\"");
        });
        mb.CreateIndex("IX_Lines_PurchaseId_ProductId", "Lines", new[] { "PurchaseId", "ProductId" }, unique: true);
        mb.CreateIndex("IX_Lines_ProductId", "Lines", "ProductId");

        mb.CreateTable("Movements", t => new {
            Id = t.Column<Guid>(nullable: false), DepotId = t.Column<Guid>(nullable: false),
            ProductId = t.Column<Guid>(nullable: false), PurchaseId = t.Column<Guid>(nullable: true),
            ReceiptId = t.Column<Guid>(nullable: true), Occurred = t.Column<DateTime>(nullable: false),
            Kind = t.Column<string>(maxLength: 16, nullable: false), Units = t.Column<int>(nullable: false),
            Reference = t.Column<string>(maxLength: 80, nullable: false)
        }, constraints: c => {
            c.PrimaryKey("PK_Movements", x => x.Id);
            c.ForeignKey("FK_Movements_Depots", x => x.DepotId, "Depots", "Id", onDelete: ReferentialAction.Cascade);
            c.ForeignKey("FK_Movements_Products", x => x.ProductId, "Products", "Id");
            c.ForeignKey("FK_Movements_Purchases", x => x.PurchaseId, "Purchases", "Id");
        });
        mb.CreateIndex("IX_Movements_DepotId_Occurred", "Movements", new[] { "DepotId", "Occurred" });
        mb.CreateIndex("IX_Movements_ProductId", "Movements", "ProductId");
        mb.CreateIndex("IX_Movements_PurchaseId", "Movements", "PurchaseId");

        mb.CreateTable("Commands", t => new {
            DepotId = t.Column<Guid>(nullable: false), Id = t.Column<Guid>(nullable: false),
            Fingerprint = t.Column<string>(maxLength: 64, nullable: false), ResultId = t.Column<Guid>(nullable: false)
        }, constraints: c => {
            c.PrimaryKey("PK_Commands", x => new { x.DepotId, x.Id });
            c.ForeignKey("FK_Commands_Depots", x => x.DepotId, "Depots", "Id", onDelete: ReferentialAction.Cascade);
        });
    }

    protected override void Down(MigrationBuilder mb)
    {
        foreach (var name in new[] { "Commands", "Movements", "Lines", "Purchases", "Products", "Depots" })
            mb.DropTable(name);
    }
}
