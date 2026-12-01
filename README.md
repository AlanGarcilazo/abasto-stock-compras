# Abasto · Stock y Compras

Aplicación de inventario para un depósito. Permite detectar faltantes, emitir órdenes a proveedores y recibirlas en varias entregas. Cada entrada de mercadería queda vinculada al remito, al producto y a la orden que la originó.

[Abrir la demo](https://abasto-stock-compras.netlify.app/) · [Descargar para Windows x64](https://github.com/AlanGarcilazo/abasto-stock-compras/releases/latest/download/Abasto-Windows.zip) · [Versiones](https://github.com/AlanGarcilazo/abasto-stock-compras/releases) · [Pruebas automáticas](https://github.com/AlanGarcilazo/abasto-stock-compras/actions/workflows/verify.yml)

![Panel de Abasto con los indicadores, faltantes y órdenes del depósito](https://github.com/AlanGarcilazo/abasto-stock-compras/releases/latest/download/panel-desktop.png)

## Probar el circuito

1. En **Inventario**, cargá un producto con stock inicial 2 y mínimo 6. Aparecerá en **Bajo mínimo**.
2. Elegí **Comprar**, ingresá el proveedor y pedí 10 unidades.
3. En el detalle de la orden, elegí **Registrar recepción**, ingresá el número de remito y recibí 6.
4. El inventario muestra 8 unidades y la orden queda parcial con 4 pendientes. En **Movimientos** podés abrir su orden de origen. Recargá el navegador y consultá los mismos datos.

Cada navegador abre un depósito propio con datos ficticios. La clave aleatoria del depósito se conserva en ese perfil del navegador. Órdenes, existencias y movimientos se guardan en la base de datos. Quien disponga de la clave puede operar ese depósito de demostración.

## Ejecutar en Windows

Instalá **SQL Server Express LocalDB**, extraé todo el ZIP y abrí **Iniciar Abasto.cmd**. El ejecutable incluye el servidor .NET y la interfaz compilada. Usa el catálogo exclusivo `AbastoStockCompras` en la instancia `(localdb)\MSSQLLocalDB`. El navegador abre [el panel local](http://127.0.0.1:5294). Cerrá la consola para detenerlo.

## Desarrollo

Requisitos de desarrollo: Node.js 24, SDK de .NET 10 y SQL Server con un catálogo exclusivo. En Windows la aplicación puede crear su catálogo de LocalDB. En Linux/macOS o con una instancia remota, configurá la variable de entorno `ConnectionStrings__Abasto`. El usuario SQL necesita permiso de migración en esa base. Las variables de ejemplo figuran en `.env.example`. La API aplica migraciones al arrancar.

```sh
npm ci
dotnet run --project api
```

En otra terminal, ejecutá `npm run dev` y abrí la URL de Vite. Las peticiones a `/api` van al servidor local del puerto 5294. Para distribuir el sitio en un solo servidor, compilá con `npm run build`, copiá `web/dist` a `api/wwwroot` y ejecutá `dotnet publish api -c Release`. El flujo de GitHub Actions genera los paquetes para IIS y Windows.

Para publicar en Netlify, configurá `ABASTO_API_ORIGIN` con el origen HTTPS del servidor de Abasto. Netlify sirve los recursos estáticos del panel y reenvía las solicitudes de HTML y `/api/*` al servidor. Así el navegador recibe la página con los avisos que agrega el alojamiento gratuito. La cadena de conexión a SQL Server se configura en IIS mediante `ConnectionStrings__Abasto`.

## Implementación

- **Interfaz** · React, Vite, TypeScript y Material UI. Redux Toolkit administra el borrador del remito y la cantidad que se está recibiendo en cada línea. El servidor devuelve los saldos confirmados.
- **API y base de datos** · ASP.NET Core, Entity Framework Core y SQL Server. El esquema relacional conserva depósitos, productos, órdenes, líneas, movimientos y claves de operación. Las migraciones están en `api/Migrations`. Los datos iniciales están en `api/SampleDepot.cs`.
- **Consistencia** · Al guardar una recepción, la API toma un bloqueo de escritura sobre la fila del depósito dentro de una transacción. Valida todas las líneas y actualiza existencias, cantidades recibidas y movimientos en el mismo commit. Dos recepciones simultáneas se resuelven contra el último saldo confirmado.
- **Reintentos** · La interfaz conserva la misma clave de idempotencia al reenviar un formulario sin cambios. La API reconoce la misma operación y devuelve el identificador de la primera confirmación. Reutilizar una clave con otro contenido devuelve HTTP 409.
- **Alcance de la demo** · El stock bajo mínimo compara existencias con el umbral de cada producto. El gráfico suma cantidades en sus respectivas unidades de catálogo. La demo admite entradas por alta y recepción.

## Pruebas

`npm run test:api` comprueba el circuito 10/6/4, reintentos, concurrencia, validación de SKU, aislamiento entre depósitos y reversión de una recepción inválida. `npm run test:ui` recorre el mismo circuito en Chromium para escritorio y móvil. Ambas suites usan la API real en el puerto 5294 y depósitos ficticios propios. Para preparar el navegador ejecutá `npx playwright install chromium`.

GitHub Actions levanta SQL Server 2022, aplica las migraciones, compila el panel, comprueba persistencia tras reiniciar la API y arranca el ZIP de Windows con LocalDB antes de publicar la versión.
