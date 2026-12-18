# Contrato: inventario

Pantalla **Inventario** (módulo 8, Administrador). Servicio en `src/api/inventory.js`.

## Ya existe en el backend (`/api/admin/inventory`, ver `docs/inventory.md` del backend)

| Lo que hace la pantalla | Endpoint |
|---|---|
| Existencias de la sucursal (bajo el mínimo primero) | `GET /api/admin/inventory?branchId=&lowStock=&size=100&sort=productName` |
| Agregar un producto con existencia 0 | `POST /api/admin/inventory/{branchId}/{productId}` `{ minimumStock }` |
| Entrada de mercadería | `POST /api/admin/inventory/{branchId}/{productId}/entries` `{ quantity, note }` |
| Cambiar el mínimo | `PUT /api/admin/inventory/{branchId}/{productId}/minimum` `{ minimumStock }` |
| Movimientos | `GET /api/admin/inventory/movements?branchId=&type=&sort=movedAt&direction=DESC` |
| Alertas | `GET /api/admin/inventory/alerts?branchId=&sort=createdAt&direction=DESC` |

El frontend adapta `lowStock` a `belowMinimum` y, tras una entrada, vuelve a leer la existencia
con `GET /api/admin/inventory/{branchId}/{productId}`. Probado con el backend local: una entrada
que devuelve la existencia al mínimo resuelve la alerta.

## Lo que falta en el backend

### 1. Catálogo de productos (HU-06-01)

"Agregar producto" lista los productos activos del catálogo (`contrato-api-pedidos.md`). Mientras
`PRODUCTS_CONNECTED` sea `false` el botón no aparece, porque los `id` de ejemplo no existen en la base.

### 2. Ajuste por conteo físico (`ADJUSTMENTS_CONNECTED = false`)

El backend no expone ajustes (solo los muestra en el historial). Para corregir una existencia
después de un conteo físico:

### `POST /api/admin/inventory/{branchId}/{productId}/adjustments`

```json
{ "quantity": -2, "note": "Latas golpeadas" }
```

Cantidad entera distinta de cero (positiva si sobran, negativa si faltan) y nota obligatoria.
Registra un movimiento `ADJUSTMENT`, aplica el cambio con `FOR UPDATE` y, por el trigger de V12,
genera o resuelve la alerta. 400 `negative_stock` si dejaría la existencia bajo cero.

### 3. Categoría en la existencia (opcional)

Agregar `categoryName` a la respuesta de existencias para mostrar la columna Categoría (hoy sale "—").
