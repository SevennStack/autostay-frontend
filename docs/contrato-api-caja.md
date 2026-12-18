# Contrato: caja por turno

Pantalla **Caja** (módulo 4). La recepcionista abre y cierra su caja; el gerente ve las de su
sucursal, las cierra y las reabre (RN-06). Servicio en `src/api/cash.js`.

## Ya existe en el backend (`/api/cash-registers`)

| Método | Ruta | Lo usa |
|---|---|---|
| `POST` | `/api/cash-registers` `{ staffShiftId, openingAmount }` | Abrir caja (recepción) |
| `GET` | `/api/cash-registers/current` | Caja abierta de la recepcionista; 404 `cash_register_not_found` = no tiene |
| `GET` | `/api/cash-registers/{id}` | Datos de la caja abierta |
| `GET` | `/api/cash-registers?status=&page=&size=&sort=openedAt&direction=DESC` | Lista de gerencia |
| `POST` | `/api/cash-registers/{id}/close` `{ declaredCash, closingComment }` | Cerrar; 400 `closing_comment_required_for_difference` |
| `POST` | `/api/cash-registers/{id}/reopen` `{ reason }` | Reabrir (solo gerente); 409 `cash_register_not_closed` |

Probado con el backend local: apertura, cierre con faltante rechazado sin comentario y aceptado
con comentario (esperado Q500, declarado Q450, diferencia −Q50).

## Ya resuelto en el backend

- Error al listar como gerente (corregido por Jorge en el PR #50 del backend).
- `staff_shift` sembrado (V21) y `GET /api/staff-shifts`; el frontend traduce `MORNING`, `AFTERNOON` y `NIGHT`.
- `GET /api/cash-registers/{id}/summary`: `{ openingAmount, cashPayments, cashRefunds, expectedCash }`.
  La recepcionista ve lo cobrado en efectivo, las devoluciones y el esperado antes de cerrar.

## Pendiente (opcional)

- Desglose de cobros por método en el resumen (`methods`), para mostrar tarjeta y transferencia además del efectivo.
- `cashierName` y `reopenings` en `CashRegisterResponse`. Sin ellos, la lista de gerencia muestra
  "Usuario {userId}" y no muestra el historial de reaperturas.
