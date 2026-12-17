# Contrato: registro de entradas (check-in)

Lo que usa la pestaña **Entrada** de "Entradas y salidas" (módulo 2, Recepcionista).
Servicio en `src/api/stays.js`.

## 1. Registrar la entrada (ya existe)

### `POST /api/stays/check-in`

Roles: Recepcionista, solo en su sucursal.

```json
{ "roomId": 1, "stayShiftId": 1, "licensePlate": "P-123ABC", "anonymousCode": null }
```

- Se envía la placa, el código anónimo o ambos (RN-07). El frontend manda uno de los dos;
  el código lo puede escribir la recepcionista o generarlo la pantalla.
- La hora de entrada la pone el servidor.

Respuesta 201:

```json
{
  "stayId": 501, "roomId": 1, "customerId": 33, "stayShiftId": 1,
  "checkInAt": "2026-12-17T21:30:00Z", "scheduledEndAt": "2026-12-18T00:30:00Z",
  "rateId": 4, "overtimeRateId": 1, "surchargePercentage": 0, "status": "ACTIVE"
}
```

| Estado | `code` | Cómo lo muestra la pantalla |
|---|---|---|
| 409 | `room_not_available` | Aviso de que otra recepcionista la ocupó o no está libre, y recarga las libres (RN-03, doble asignación) |
| 409 | `customer_identifier_conflict` | La placa y el código son de clientes distintos |
| 400 | `customer_identifier_required`, `invalid_license_plate`, `invalid_anonymous_code` | Mensaje junto al formulario |
| 400 | `outside_stay_shift_schedule` | El turno noche solo se vende de 22:00 a 06:00 |
| 403 | `forbidden` | Rol sin permiso o sucursal ajena |
| 404 | `room_not_found`, `pricing_configuration_not_found` | Mensaje con el código |

## 2. Catálogo de turnos para recepción (pendiente)

Hoy los turnos solo se leen dentro de `GET /api/admin/rates`, exclusivo del Administrador.
Mientras no exista este endpoint, `SHIFTS_CONNECTED = false` y el frontend usa el mismo
catálogo sembrado en `stay_shift` (V10), con los mismos `id`.

### `GET /api/stay-shifts`

Roles: Administrador, Gerente, Recepcionista. Sin paginar.

```json
[
  { "id": 1, "code": "3H", "name": "3 horas", "durationMinutes": 180, "startTime": null, "endTime": null },
  { "id": 4, "code": "NIGHT", "name": "Noche", "durationMinutes": null, "startTime": "22:00:00", "endTime": "06:00:00" }
]
```

Es el mismo `StayShiftResponse` que ya devuelve `/api/admin/rates`.
