using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Abasto;

public sealed class DesignTimeDb : IDesignTimeDbContextFactory<InventoryDb>
{
    public InventoryDb CreateDbContext(string[] args)
    {
        var connection = Environment.GetEnvironmentVariable("ConnectionStrings__Abasto")
            ?? @"Server=(localdb)\MSSQLLocalDB;Database=AbastoStockCompras;Integrated Security=true";
        return new InventoryDb(new DbContextOptionsBuilder<InventoryDb>().UseSqlServer(connection).Options);
    }
}
