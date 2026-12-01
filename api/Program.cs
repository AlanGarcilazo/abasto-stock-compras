using System.Diagnostics;
using System.Security.Cryptography;
using System.Threading.RateLimiting;
using Abasto;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

var openBrowser = args.Contains("--open");
var builder = WebApplication.CreateBuilder(new WebApplicationOptions {
    Args = args.Where(a => a != "--open").ToArray(),
    ContentRootPath = AppContext.BaseDirectory
});
var connection = builder.Configuration.GetConnectionString("Abasto");
if (string.IsNullOrWhiteSpace(connection))
{
    if (!OperatingSystem.IsWindows()) throw new InvalidOperationException("Configurá ConnectionStrings__Abasto para SQL Server.");
    connection = @"Server=(localdb)\MSSQLLocalDB;Database=AbastoStockCompras;Integrated Security=true;TrustServerCertificate=true";
}
builder.Services.AddDbContext<InventoryDb>(options => options.UseSqlServer(connection));
builder.Services.AddScoped<InventoryService>();
builder.Services.AddRateLimiter(options => {
    options.RejectionStatusCode = 429;
    options.AddPolicy("open", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "local", _ => new FixedWindowRateLimiterOptions {
            PermitLimit = 50, Window = TimeSpan.FromMinutes(1), QueueLimit = 0, AutoReplenishment = true }));
});
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = 64 * 1024);
const string localAddress = "http://127.0.0.1:5294";
if (openBrowser || string.IsNullOrEmpty(builder.Configuration["urls"]) && string.IsNullOrEmpty(builder.Configuration["HTTP_PORTS"]))
    builder.WebHost.UseUrls(localAddress);

var app = builder.Build();
await using (var scope = app.Services.CreateAsyncScope())
    await scope.ServiceProvider.GetRequiredService<InventoryDb>().Database.MigrateAsync();

app.Use(async (ctx, next) => {
    if (ctx.Request.Path.StartsWithSegments("/api")) ctx.Response.Headers.CacheControl = "no-store";
    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    try { await next(); }
    catch (InventoryError e) {
        ctx.Response.StatusCode = e.Status;
        await ctx.Response.WriteAsJsonAsync(new { error = e.Message });
    }
});
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseRateLimiter();
app.MapGet("/api/health", async (InventoryDb db) => await db.Database.CanConnectAsync()
    ? Results.Ok(new { service = "Abasto", database = "ok" }) : Results.StatusCode(503));
app.MapPost("/api/session", async (HttpContext ctx, InventoryDb db) => {
    await SampleDepot.Open(db, Depot(ctx));
    return Results.NoContent();
}).RequireRateLimiting("open");
app.MapGet("/api/state", (HttpContext ctx, InventoryService service) => service.Snapshot(Depot(ctx)));
app.MapPost("/api/products", (HttpContext ctx, AddProduct input, InventoryService service) => {
    var depot = Depot(ctx);
    return service.Write(depot, Key(ctx), "product", input, () => service.Product(depot, input));
});
app.MapPost("/api/orders", (HttpContext ctx, AddPurchase input, InventoryService service) => {
    var depot = Depot(ctx);
    return service.Write(depot, Key(ctx), "order", input, () => service.Purchase(depot, input));
});
app.MapPost("/api/orders/{id:guid}/receipts", (HttpContext ctx, Guid id, AddReceipt input, InventoryService service) => {
    var depot = Depot(ctx);
    return service.Write(depot, Key(ctx), $"receive/{id}", input, () => service.Receive(depot, id, input));
});
app.Map("/api/{**path}", () => Results.NotFound(new { error = "Ruta de API desconocida." }));
app.MapFallbackToFile("index.html");
if (openBrowser)
{
    app.Lifetime.ApplicationStarted.Register(() => {
        Console.WriteLine($"Abasto está disponible en {localAddress}");
        if (Environment.GetEnvironmentVariable("ABASTO_OPEN_BROWSER") == "0") return;
        try { Process.Start(new ProcessStartInfo(localAddress) { UseShellExecute = true }); }
        catch (Exception) { Console.WriteLine("Abrí esa dirección en tu navegador."); }
    });
}
await app.RunAsync();

static Guid Depot(HttpContext ctx)
{
    var auth = ctx.Request.Headers.Authorization.ToString();
    if (!auth.StartsWith("Bearer ", StringComparison.Ordinal) || !Guid.TryParseExact(auth[7..], "D", out var token) || token == Guid.Empty)
        throw new InventoryError("Hace falta una sesión de depósito válida.", 401);
    return new Guid(SHA256.HashData(token.ToByteArray()).AsSpan(0, 16));
}

static Guid Key(HttpContext ctx) =>
    Guid.TryParseExact(ctx.Request.Headers["Idempotency-Key"], "D", out var key) && key != Guid.Empty
        ? key : throw new InventoryError("Hace falta un identificador para guardar la operación.");
