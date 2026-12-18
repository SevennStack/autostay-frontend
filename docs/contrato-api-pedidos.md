# Contrato: productos, pedidos y cocina

Pantallas **Productos** (Administrador), **Pedidos** (Recepcionista) y **Pedidos pendientes**
(Cocina), módulo 6. Servicios en `src/api/products.js` y `src/api/orders.js`.

## Ya existe en el backend (PR #52)

| Lo que hace la pantalla | Endpoint |
|---|---|
| Catálogo de administración | `GET /api/admin/products` (lista completa; el frontend filtra y pagina) |
| Crear y editar producto | `POST` y `PUT /api/admin/products/{id}` `{ categoryId, name, price, requiresKitchen }` |
| Activar o desactivar | `PATCH /api/admin/products/{id}/active` `{ active }` |
| Categorías | `GET /api/admin/product-categories` |
| Carta de recepción | `GET /api/catalog/products` (solo activos) |
| Cargar pedido | `POST /api/orders` `{ stayId, origin, items: [{ productId, quantity }] }` |
| Pedidos de una estancia | `GET /api/stays/{stayId}/orders` |
| Anular pedido sin entregar | `POST /api/orders/{orderId}/cancel` (devuelve el inventario) |
| Cola de cocina | `GET /api/kitchen/orders` |
| Avanzar en cocina | `PATCH /api/kitchen/orders/{id}/status` `{ status }`: `PENDING → PREPARING → DELIVERED` |

Las estancias activas de recepción se leen del tablero (`GET /api/rooms`). Probado con el backend
local: pedido de un club sándwich a la 101, cocina lo prepara y lo entrega, y el inventario baja
de 10 a 9 con su movimiento `EXIT`.

## Lo que falta (opcional, mejora la pantalla)

- `roomNumber` en `OrderResponse`: cocina no puede leer el tablero y hoy muestra "Estancia N".
- `stock` en `GET /api/catalog/products`: hoy recepción no ve cuántas unidades quedan; el servidor
  rechaza con `insufficient_stock` si no alcanza.
- `lowStockAlerts` en la respuesta de entrega, para avisar en cocina cuando un producto queda bajo el mínimo.
- Un listado de pedidos de la sucursal (`GET /api/orders?status=`) para no consultar estancia por estancia.
