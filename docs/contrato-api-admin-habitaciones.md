# Contrato: administración de habitaciones y tarifas

> **Estado:** los endpoints de habitaciones, sucursales y tipos ya están en el backend (`develop`),
> con listas **paginadas**. Diferencias con esta propuesta: no se puede editar una habitación
> ocupada o reservada, ni desactivar una en limpieza. Las tarifas (`GET/PUT /api/admin/rates`)
> también están implementadas (PR #42) con la misma forma de esta propuesta.

Endpoints que necesita la pantalla **Sucursales y habitaciones** (módulo 1, rol Administrador).
El frontend ya los consume en `src/api/admin.js`; mientras no existan se usan datos
simulados con `VITE_USE_MOCKS=true`.

Todas las rutas `/api/admin/**` ya están restringidas al rol Administrador en
`SecurityConfiguration`. Errores con el formato de siempre: `{ "code": "..." }`.

## Catálogos

### `GET /api/branches`

```json
[{ "id": 1, "name": "Sucursal Central" }]
```

### `GET /api/room-types`

```json
[{ "id": 1, "name": "Estándar", "description": "Cama matrimonial y garaje privado" }]
```

## Habitaciones

Objeto `AdminRoom` (lo devuelven todas las rutas de esta sección):

```json
{
  "id": 8,
  "branchId": 1,
  "number": "108",
  "garageNumber": "G108",
  "roomTypeId": 2,
  "roomType": "Jacuzzi",
  "status": "MAINTENANCE",
  "maintenanceNote": "Jacuzzi sin presión",
  "active": true
}
```

| Método y ruta | Cuerpo | Respuesta | Errores |
|---|---|---|---|
| `GET /api/admin/rooms?branchId=1` | — | `AdminRoom[]` (incluye inactivas) | — |
| `POST /api/admin/rooms` | `{ branchId, roomTypeId, number, garageNumber }` | 201, `AdminRoom` en estado `AVAILABLE` | 409 `room_number_taken`, 409 `garage_number_taken`, 400 `invalid_request` |
| `PUT /api/admin/rooms/{id}` | `{ roomTypeId, number, garageNumber }` | 200, `AdminRoom` | 404 `room_not_found`, 409 `room_number_taken`, 409 `garage_number_taken` |
| `PATCH /api/admin/rooms/{id}/active` | `{ active: true \| false }` | 200, `AdminRoom` | 409 `room_in_use` (ocupada o reservada) |
| `POST /api/admin/rooms/{id}/maintenance` | `{ note }` | 200, `AdminRoom` en `MAINTENANCE` | 409 `room_not_available` (no está libre) |
| `DELETE /api/admin/rooms/{id}/maintenance` | — | 200, `AdminRoom` en `AVAILABLE` | 409 `room_not_in_maintenance` |

Notas:

- `number` y `garageNumber`: 1 a 10 caracteres (letras, números o guiones), únicos por
  sucursal (ya lo garantizan los `UNIQUE` de la tabla `room`).
- El estado **no** se edita con `PUT`; solo cambia por los flujos (check-in, check-out,
  limpieza, mantenimiento). Cada cambio debería quedar en `room_status_history`.
- Desactivar no borra: la habitación deja de aparecer en el tablero y conserva su historial.

## Tarifas

### `GET /api/admin/rates`

Devuelve las tarifas vigentes hoy.

```json
{
  "roomTypes": [{ "id": 1, "name": "Estándar", "description": "..." }],
  "stayShifts": [{ "id": 1, "code": "3H", "name": "3 horas" }],
  "rates": [{ "roomTypeId": 1, "stayShiftId": 1, "amount": 120.0, "validFrom": "2026-12-13" }],
  "overtime": [{ "roomTypeId": 1, "hourlyAmount": 40.0, "validFrom": "2026-12-13" }],
  "surchargeDays": [{ "isoDay": 5, "name": "Viernes", "percentage": 20.0 }]
}
```

`surchargeDays` trae los 7 días (1 = lunes … 7 = domingo); los que no tienen recargo van con `0`.

### `PUT /api/admin/rates`

```json
{
  "rates": [{ "roomTypeId": 1, "stayShiftId": 1, "amount": 125.0 }],
  "overtime": [{ "roomTypeId": 1, "hourlyAmount": 40.0 }],
  "surchargeDays": [{ "isoDay": 5, "percentage": 20.0 }]
}
```

- Cada monto distinto al vigente crea una versión nueva con `valid_from = hoy` y cierra la
  anterior con `valid_until = ayer`, para no alterar cobros pasados.
- Validaciones: montos > 0, porcentajes entre 0 y 100. Error 400 `invalid_request`.
- Respuesta: lo mismo que `GET /api/admin/rates` ya actualizado.
- Como mueve precios, conviene registrarlo en la bitácora de auditoría.
