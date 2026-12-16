# Contrato propuesto: registro de entradas (check-in)

Lo que necesita la pestaña **Entrada** de "Entradas y salidas" (módulo 2, Recepcionista).
El frontend ya consume estos endpoints en `src/api/stays.js`; mientras no existan,
`STAYS_CONNECTED = false` y se usan datos simulados. El precio de la vista previa ya usa
el endpoint real `POST /api/pricing/quote`.

## 1. Catálogo de turnos para recepción

Hoy los turnos solo se pueden leer dentro de `GET /api/admin/rates`, que es exclusivo del
Administrador. Recepción necesita un catálogo propio (pequeño, sin paginar):

### `GET /api/stay-shifts`

Roles: Administrador, Gerente, Recepcionista.

```json
[
  { "id": 1, "code": "3H", "name": "3 horas", "durationMinutes": 180, "startTime": null, "endTime": null },
  { "id": 4, "code": "NIGHT", "name": "Noche", "durationMinutes": null, "startTime": "22:00:00", "endTime": "06:00:00" }
]
```

Es el mismo `StayShiftResponse` que ya devuelve `/api/admin/rates`.

## 2. Registrar la entrada

### `POST /api/stays`

Roles: Recepcionista (y Gerente si el equipo lo decide). La sucursal sale del usuario autenticado.

```json
{ "roomId": 1, "stayShiftId": 1, "plate": "P-123ABC" }
```

- `plate`: placa del vehículo (`^[A-Z0-9-]{5,10}$`, igual que `customer.license_plate`).
  Si va en `null`, el backend crea o reutiliza un cliente con **código anónimo** y lo devuelve (RN-07).
- La hora de entrada la pone el servidor; no la manda el cliente.
- El precio del turno se calcula y se **guarda en la estancia** con las tarifas vigentes, para
  que el cobro de salida no cambie si después se modifican las tarifas.

Respuesta 201:

```json
{
  "id": 501,
  "roomId": 1,
  "stayShiftCode": "3H",
  "plate": "P-***BC",
  "anonymousCode": null,
  "checkInAt": "2026-12-16T21:30:00Z",
  "expectedCheckOutAt": "2026-12-17T00:30:00Z",
  "visitsThisMonth": 5,
  "frequentCustomerDiscount": true
}
```

- `plate` ya enmascarada según el rol (RN-07).
- `visitsThisMonth` y `frequentCustomerDiscount`: para avisar en recepción que al salir se
  aplicará el descuento por cliente frecuente (a partir de la 5.ª visita del mes).

### Errores

| Estado | `code` | Cuándo |
|---|---|---|
| 409 | `room_not_available` | La habitación no está `AVAILABLE` o la tomó otra recepcionista en ese instante (RN-03, escenario de doble asignación) |
| 400 | `invalid_request` | Placa con formato inválido, turno inexistente |
| 400 | `outside_stay_shift_schedule` | Turno noche fuera de 22:00–06:00 |
| 403 | `forbidden` | Habitación de otra sucursal o rol sin permiso |
| 404 | `room_not_found` | La habitación no existe |

## Concurrencia (escenario de la demo)

Dos recepcionistas asignan la misma habitación a la vez: una gana y la otra recibe
`409 room_not_available`. Según `backend-conventions.md`: transacción `READ COMMITTED`,
`SELECT … FOR UPDATE` sobre la fila de `room`, comprobar `status = 'AVAILABLE'`, crear la
estancia y cambiar el estado a `OCCUPIED` en la misma transacción. El frontend, al recibir
el 409, muestra el aviso y recarga la lista de habitaciones libres.
