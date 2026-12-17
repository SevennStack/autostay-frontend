# Contrato propuesto: inventario

Lo que necesita la pantalla **Inventario** (módulo 8, Administrador). El frontend ya lo consume
en `src/api/inventory.js`; mientras no exista, `INVENTORY_CONNECTED = false` y se usan datos
simulados. Las sucursales del selector ya vienen de `GET /api/branches`.

Tablas: `inventory`, `inventory_movement`, `stock_alert` (V12). Solo Administrador (403 para los demás).

## Existencias

### `GET /api/admin/inventory?branchId=1`

Sin paginar (el catálogo es pequeño). Los que están bajo el mínimo primero.

```json
[
  { "productId": 8, "productName": "Alitas BBQ", "categoryName": "Cocina", "productActive": true,
    "stock": 4, "minimumStock": 6, "belowMinimum": true }
]
```

## Movimientos

### `POST /api/admin/inventory/movements`

```json
{ "branchId": 1, "productId": 8, "type": "ENTRY", "quantity": 24, "note": "Compra al proveedor" }
```

- `ENTRY`: cantidad positiva (mercadería que entra).
- `ADJUSTMENT`: diferencia de un conteo físico, positiva o negativa, con nota obligatoria.
- Las salidas (`EXIT`) no se registran aquí: las crea la entrega de un pedido en cocina.

En una transacción: inserta el `inventory_movement`, actualiza `inventory.stock` y, por el
trigger de V12, crea el `stock_alert` si queda bajo el mínimo. Una existencia que vuelve al
mínimo o más marca las alertas abiertas como resueltas. Responde la fila de existencias actualizada.

| Estado | `code` | Cuándo |
|---|---|---|
| 400 | `negative_stock` | El ajuste dejaría la existencia bajo cero (`CHECK stock >= 0`) |
| 400 | `invalid_request` | Cantidad cero, no entera o entrada negativa |
| 404 | `inventory_not_found` | El producto no está en el inventario de la sucursal |

### `GET /api/admin/inventory/movements?branchId=1&productId=&type=&page=0&size=20`

Paginado, del más reciente al más antiguo:

```json
{ "id": 2, "productId": 8, "productName": "Alitas BBQ", "type": "EXIT", "quantity": -2,
  "movedAt": "2026-12-17T16:45:00Z", "note": "Pedido 68", "userName": "Cocina" }
```

## Mínimo

### `PUT /api/admin/inventory/{branchId}/{productId}/minimum`

```json
{ "minimumStock": 6 }
```

Si el nuevo mínimo deja la existencia por debajo, se genera la alerta (trigger de V12).

## Alertas

### `GET /api/admin/inventory/alerts?branchId=1&resolved=false`

```json
[ { "id": 1, "productId": 8, "productName": "Alitas BBQ", "stock": 4, "minimumStock": 6,
    "createdAt": "2026-12-17T16:45:00Z", "resolved": false } ]
```

Las mismas alertas alimentan el reporte de consumos del panel gerencial.
