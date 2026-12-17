# Contrato propuesto: caja por turno

Lo que necesita la pantalla **Caja** (módulo 4). La recepcionista abre y cierra su caja;
el gerente ve las de la sucursal, cierra las abiertas y reabre las cerradas (RN-06).
El frontend ya consume estos endpoints en `src/api/cash.js`; mientras no existan,
`CASH_CONNECTED = false` y se usan datos simulados.

Tablas: `staff_shift`, `cash_register_shift`, `cash_register_reopening`, `payment` (V6, V8, V17).

## Turnos del personal

### `GET /api/staff-shifts`

```json
[ { "id": 1, "name": "Mañana", "startTime": "06:00:00", "endTime": "14:00:00" } ]
```

## Caja de la recepcionista

### `GET /api/cash-register/current`

Caja abierta del usuario autenticado. **204** si no tiene ninguna.

### `POST /api/cash-register`

```json
{ "staffShiftId": 2, "openingAmount": 500.00 }
```

201 con la caja creada. **409 `cash_register_already_open`** si ya tiene una
(índice único `uq_cash_register_shift_open_user` de V17).

### `GET /api/cash-register/{id}/summary`

```json
{
  "id": 31, "branchId": 1, "cashierName": "Recepción 1", "staffShift": "Tarde",
  "openedAt": "2026-12-17T14:00:00Z", "openingAmount": 500.00, "status": "OPEN",
  "methods": [
    { "method": "Efectivo", "isCash": true, "count": 9, "amount": 1240.00 },
    { "method": "Tarjeta", "isCash": false, "count": 5, "amount": 860.00 }
  ],
  "chargesCount": 14, "totalCharged": 2100.00,
  "expectedCash": 1740.00
}
```

`expectedCash = openingAmount + pagos en efectivo no anulados de la caja` (cobros y anticipos).

### `POST /api/cash-register/{id}/close`

Roles: la recepcionista dueña de la caja o el gerente de la sucursal. Transacción con
`SELECT … FOR UPDATE` sobre la caja para que no entre un cobro mientras se cierra.

```json
{ "declaredCash": 1700.00, "comment": "Faltaron Q40, se revisa con el turno siguiente." }
```

Respuesta 200: la caja con `status: "CLOSED"`, `closedAt`, `closedBy`, `expectedCash`,
`declaredCash`, `difference` (columna generada) y `closingComment`.

| Estado | `code` | Cuándo |
|---|---|---|
| 400 | `closing_comment_required` | `declaredCash ≠ expectedCash` sin comentario (escenario de faltante, RN-06) |
| 409 | `cash_register_not_open` | Ya estaba cerrada |
| 403 | `forbidden` | Caja de otro usuario sin ser gerente |

## Gerencia

### `GET /api/cash-register?status=CLOSED&branchId=1&from=2026-12-01&to=2026-12-17&page=0&size=15`

Paginado. Cada elemento trae los campos de la caja más `reopenings`:

```json
{ "reopenings": [ { "managerName": "Gerencia", "reopenedAt": "…", "reason": "…", "previousDifference": -120.00 } ] }
```

### `POST /api/cash-register/{id}/reopen`

Solo Gerente (403 para los demás, aunque se conozca la ruta).

```json
{ "reason": "Faltaba registrar un cobro con tarjeta." }
```

Inserta en `cash_register_reopening` con la diferencia anterior y deja la caja `OPEN`.

| Estado | `code` | Cuándo |
|---|---|---|
| 400 | `reopen_reason_required` | Sin motivo |
| 409 | `cash_register_not_closed` | La caja ya estaba abierta (acción repetida) |
| 403 | `forbidden` | Rol distinto de Gerente |

Aperturas, cierres y reaperturas quedan en `audit_log` (RN-08).
