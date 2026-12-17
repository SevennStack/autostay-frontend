# Contrato propuesto: productos, pedidos y cocina

Lo que necesitan las pantallas **Productos** (Administrador), **Pedidos** (Recepcionista) y
**Pedidos pendientes** (Cocina), módulo 6. El frontend ya los consume en `src/api/products.js`
y `src/api/orders.js`; mientras no existan, `PRODUCTS_CONNECTED` y `ORDERS_CONNECTED` están
en `false` y se usan datos simulados.

Tablas: `product_category`, `product`, `customer_order`, `customer_order_item`, `inventory`,
`inventory_movement`, `stock_alert` (V11, V12).

## Catálogo

### `GET /api/product-categories`

```json
[ { "id": 1, "name": "Bebidas" } ]
```

### `GET /api/products?active=true`

Roles: Recepcionista y Cocina. Carta sin paginar con las existencias de la sucursal del usuario.

```json
[ { "id": 7, "categoryId": 3, "categoryName": "Cocina", "name": "Club sándwich", "price": 55.00, "requiresKitchen": true, "active": true, "stock": 7 } ]
```

### Administración (solo Administrador)

| Método | Ruta | Cuerpo |
|---|---|---|
| `GET` | `/api/admin/products?q=&categoryId=&active=&page=&size=` | Paginado, mismo elemento que arriba |
| `POST` | `/api/admin/products` | `{ "name": "Alitas BBQ", "categoryId": 3, "price": 65.00, "requiresKitchen": true }` |
| `PUT` | `/api/admin/products/{id}` | Igual que `POST` |
| `PATCH` | `/api/admin/products/{id}/active` | `{ "active": false }` |

Los productos no se borran (hay pedidos que los referencian): se desactivan.
Cambiar el precio no altera pedidos anteriores porque `customer_order_item.unit_price` guarda el precio del momento.

| Estado | `code` | Cuándo |
|---|---|---|
| 409 | `product_name_taken` | Nombre repetido (`product.name` es único) |
| 400 | `invalid_request` | Nombre vacío, precio ≤ 0 o categoría inexistente |

## Pedidos

### `GET /api/orders?status=PENDING,PREPARING&stayId=&page=0&size=30`

```json
{
  "content": [
    {
      "id": 72, "stayId": 506, "roomNumber": "107", "origin": "RECEPTION",
      "status": "PREPARING", "orderedAt": "2026-12-17T18:20:00Z", "deliveredAt": null,
      "requiresKitchen": true, "total": 55.00,
      "items": [ { "productId": 7, "name": "Club sándwich", "quantity": 1, "unitPrice": 55.00 } ]
    }
  ],
  "page": 0, "size": 30, "totalElements": 1, "totalPages": 1, "first": true, "last": true
}
```

### `POST /api/orders`

Roles: Recepcionista. Carga el pedido a una estancia **activa** (RN-05).

```json
{ "stayId": 506, "origin": "ROOM", "items": [ { "productId": 7, "quantity": 1 } ] }
```

| Estado | `code` | Cuándo |
|---|---|---|
| 409 | `stay_not_active` | La estancia ya se cerró (trigger `fn_require_active_stay_for_order`, `RN051`) |
| 409 | `insufficient_stock` | No alcanza la existencia de algún producto |

### `PATCH /api/orders/{id}/status`

Roles: Cocina. `{ "status": "PREPARING" }` o `{ "status": "DELIVERED" }`.

Al entregar, en la misma transacción: `delivered_by`, `delivered_at`, un `inventory_movement`
`EXIT` por producto y el descuento de `inventory.stock`; el trigger de V12 crea el `stock_alert`
si queda bajo el mínimo. La respuesta trae el pedido y las alertas nuevas para avisar en cocina:

```json
{ "id": 72, "status": "DELIVERED", "lowStockAlerts": [ { "productName": "Club sándwich", "stock": 5, "minimumStock": 6 } ] }
```

409 `invalid_order_status` si el pedido ya cambió (por ejemplo, ya entregado).

### `POST /api/orders/{id}/cancel`

Roles: Recepcionista y Cocina. `{ "reason": "El cliente lo canceló." }`. Solo pedidos sin entregar;
409 `order_already_delivered` en otro caso.

Un pedido `DELIVERED` sin `charge_id` bloquea la salida hasta cobrarse en ella; uno `PENDING` o
`PREPARING` devuelve `orders_pending` en el check-out (ver `contrato-api-salida-cobro.md`).
