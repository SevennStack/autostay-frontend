# Contrato: reservas con anticipo

Pantalla **Reservas** (módulo 5, Recepcionista). Servicio en `src/api/reservations.js`.

## Ya existe en el backend (`/api/reservations`)

| Lo que hace la pantalla | Endpoint |
|---|---|
| Listar (Pendientes, Todas, No llegaron) | `GET /api/reservations?status=&page=&size=` |
| Reservar y cobrar el anticipo | `POST /api/reservations` `{ roomId, stayShiftId, expectedArrivalAt, licensePlate, anonymousCode, paymentMethodCode, cashRegisterShiftId }` |
| Registrar la llegada | `POST /api/reservations/{id}/check-in` → `{ reservation, stay }` |
| Cancelar, con o sin devolución | `POST /api/reservations/{id}/cancel` `{ refundDeposit, paymentMethodCode, cashRegisterShiftId }` |

La inasistencia la resuelve el backend con su tarea programada (RN-04). La caja y el método se
toman de la caja abierta del recepcionista. Probado con el backend local: reserva de la 103
(Suite, 3 horas) con anticipo de Q75, cancelación con devolución de Q75 y llegada que ocupa la habitación.

## Lo que falta en el backend

### 1. Vista previa del anticipo (`RESERVATION_QUOTE_CONNECTED = false`)

Para mostrar el anticipo **antes** de cobrar. Mientras no exista, el frontend lo estima con
`POST /api/pricing/quote` (real) y el porcentaje configurado, y avisa que el servidor confirma el
monto al reservar.

### `POST /api/reservations/quote`

```json
{ "roomId": 3, "stayShiftId": 1, "expectedArrivalAt": "2026-12-18T02:15:00Z" }
```

```json
{ "estimatedAmount": 250.00, "depositPercentage": 30, "depositAmount": 75.00, "expiresAt": "2026-12-18T02:35:00Z" }
```

### 2. Campos extra en `ReservationResponse`

Hoy la lista muestra "Cliente N" y no sabe el tipo ni el vencimiento. Agregar:

- `plate` (enmascarada según el rol, RN-07) y `anonymousCode`
- `roomType`
- `expiresAt` (llegada más la tolerancia de inasistencia; el tablero ya lo calcula)

Mientras no lleguen, el vencimiento se calcula con `reservation_no_show_grace_period_minutes`.
