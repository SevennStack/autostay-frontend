# Contrato propuesto: reservas con anticipo

Lo que necesita la pantalla **Reservas** (módulo 5, Recepcionista). El frontend ya consume
estos endpoints en `src/api/reservations.js`; mientras no existan,
`RESERVATIONS_CONNECTED = false` y se usan datos simulados.

Tablas: `reservation`, `payment` (con `reservation_id`), `stay.reservation_id` (V7, V8, V17).

## Listar

### `GET /api/reservations?status=PENDING&page=0&size=15`

`status` opcional: `PENDING`, `FULFILLED`, `NO_SHOW`, `CANCELLED`. Ordenadas por llegada, la más reciente primero.

```json
{
  "content": [
    {
      "id": 41, "roomId": 6, "roomNumber": "106", "roomType": "Jacuzzi",
      "plate": "P-***771", "anonymousCode": null,
      "stayShiftCode": "6H", "stayShiftName": "6 horas",
      "createdAt": "2026-12-17T16:20:00Z",
      "expectedArrivalAt": "2026-12-17T19:20:00Z",
      "expiresAt": "2026-12-17T19:40:00Z",
      "estimatedAmount": 300.00, "depositPercentage": 30, "depositAmount": 90.00,
      "status": "PENDING", "depositRetained": false
    }
  ],
  "page": 0, "size": 15, "totalElements": 1, "totalPages": 1, "first": true, "last": true
}
```

`expiresAt = expectedArrivalAt + 20 min` (RN-04, valor de configuración).

## Anticipo antes de reservar

### `POST /api/reservations/quote`

```json
{ "roomId": 6, "stayShiftId": 2, "expectedArrivalAt": "2026-12-17T19:20:00Z" }
```

```json
{ "estimatedAmount": 300.00, "depositPercentage": 30, "depositAmount": 90.00, "expiresAt": "2026-12-17T19:40:00Z" }
```

El monto estimado usa la tarifa y el recargo del día de la llegada. El porcentaje sale de la configuración.

## Crear

### `POST /api/reservations`

Roles: Recepcionista con caja abierta.

```json
{
  "roomId": 6, "stayShiftId": 2,
  "licensePlate": "P-552HJK", "anonymousCode": null,
  "expectedArrivalAt": "2026-12-17T19:20:00Z",
  "payment": { "paymentMethodId": 1, "reference": null }
}
```

En una transacción: bloquea la habitación (`FOR UPDATE`), exige que esté `AVAILABLE`, crea la
reserva, registra el `payment` del anticipo en la caja abierta y pasa la habitación a `RESERVED`.
Respuesta 201 con la reserva.

| Estado | `code` | Cuándo |
|---|---|---|
| 409 | `room_not_available` | La habitación no está libre |
| 409 | `room_already_reserved` | Ya tiene una reserva pendiente (`uq_reservation_pending_room`) |
| 409 | `cash_register_closed` | Sin caja abierta para cobrar el anticipo |
| 409 | `customer_identifier_conflict` | Placa y código de clientes distintos |
| 400 | `arrival_in_past` | Hora pactada ya pasada |

## Llegada del cliente

### `POST /api/reservations/{id}/check-in`

Crea la estancia con `reservation_id`, aplica el anticipo en el cobro de salida
(`appliedDeposit`), marca la reserva `FULFILLED` y la habitación `OCCUPIED`.

```json
{ "reservationId": 41, "stayId": 641, "roomNumber": "106", "scheduledEndAt": "2026-12-18T01:20:00Z" }
```

| Estado | `code` | Cuándo |
|---|---|---|
| 409 | `reservation_not_pending` | Ya se resolvió |
| 409 | `reservation_expired` | Pasaron los 20 minutos de tolerancia |

## Cancelar

### `POST /api/reservations/{id}/cancel`

```json
{ "reason": "El cliente avisó que no vendría." }
```

Marca `CANCELLED` y libera la habitación. 409 `reservation_not_pending` si ya se resolvió.

## Inasistencia (sin endpoint)

Un proceso del backend (tarea programada o revisión al consultar) marca `NO_SHOW` las reservas
`PENDING` con `expiresAt` vencido, pone `deposit_retained = true` y devuelve la habitación a
`AVAILABLE` (RN-04, escenario de la demo). La pantalla solo muestra el resultado.
