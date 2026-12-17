# Contrato: habitaciones del tablero

> **Estado:** implementado en el backend (`develop`). La respuesta real viene **paginada**
> (`content`, `page`, `size`, `totalElements`, `totalPages`, `first`, `last`); el frontend pide
> todas las páginas de la sucursal. **Falta (ST-03-01):** `stay`, `reservation` y `housekeeper`
> todavía llegan en `null`; ver "Llenar el tablero desde `v_room_board`" al final.

Endpoint que necesita la pantalla **Habitaciones** (tablero en tiempo real, módulo 3).
El frontend ya lo consume en `src/api/rooms.js`; mientras no exista se usan datos
simulados con `VITE_USE_MOCKS=true`.

## `GET /api/rooms`

| Parámetro | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `branchId` | entero | No | Sucursal a consultar. Si no se envía, se usa la del usuario. Solo Gerente y Administrador pueden pedir otra sucursal. |

**Roles:** Recepcionista y Gerente (403 para los demás).

### Respuesta 200

```json
[
  {
    "id": 4,
    "number": "104",
    "garageNumber": "G104",
    "roomType": "Estándar",
    "status": "OCCUPIED",
    "statusSince": "2026-12-13T14:05:00Z",
    "stay": {
      "id": 503,
      "plate": "P-***12",
      "shiftCode": "3H",
      "checkInAt": "2026-12-13T14:05:00Z",
      "expectedCheckOutAt": "2026-12-13T17:05:00Z"
    },
    "reservation": null,
    "housekeeper": null,
    "maintenanceNote": null
  }
]
```

| Campo | Tipo | Notas |
|---|---|---|
| `id` | entero | `room.id` |
| `number` | texto | `room.number` |
| `garageNumber` | texto | `room.garage_number` |
| `roomType` | texto | Nombre del tipo (`room_type.name`) |
| `status` | texto | `AVAILABLE`, `RESERVED`, `OCCUPIED`, `CLEANING` o `MAINTENANCE` (los mismos de `room.status`) |
| `statusSince` | fecha ISO-8601 | `room.status_since` |
| `stay` | objeto o `null` | Solo si `status = OCCUPIED` |
| `stay.plate` | texto | **Ya enmascarada** según el rol (RN-07) |
| `stay.shiftCode` | texto | `3H`, `6H`, `12H` o `NIGHT` (`stay_shift.code`) |
| `stay.checkInAt` | fecha ISO-8601 | Hora de entrada |
| `stay.expectedCheckOutAt` | fecha ISO-8601 | Fin del turno contratado, sin tolerancia |
| `reservation` | objeto o `null` | Solo si `status = RESERVED` |
| `reservation.expectedArrivalAt` | fecha ISO-8601 | Hora pactada de llegada |
| `reservation.expiresAt` | fecha ISO-8601 | Llegada + 20 min (RN-04) |
| `housekeeper` | texto o `null` | Nombre de la camarera si `status = CLEANING` |
| `maintenanceNote` | texto o `null` | Falla reportada si `status = MAINTENANCE` |

Fechas en UTC con zona (`Instant` en Java). El frontend calcula en pantalla el tiempo
restante y resalta los turnos por vencer; **no** calcula cobros.

### Errores

Mismo formato que el resto de la API: `{ "code": "..." }`.

| Estado | `code` | Cuándo |
|---|---|---|
| 401 | `unauthorized` | Token ausente o vencido |
| 403 | `forbidden` | Rol sin acceso o sucursal ajena |

## Tiempo real

Por ahora el frontend vuelve a pedir `GET /api/rooms` cada 15 segundos. Si después se
agrega WebSocket o SSE, basta con emitir un evento cuando cambie una habitación y el
frontend recargará la lista.

## Llenar el tablero desde `v_room_board` (pendiente, ST-03-01)

Desde el check-in real (`POST /api/stays/check-in`) ya hay estancias activas, pero el tablero no
las muestra: una habitación ocupada sale sin tiempo restante y sin alerta. La vista `v_room_board`
(V18) ya calcula todo lo necesario; basta con que `GET /api/rooms` la lea y llene los objetos:

| Campo de la respuesta | Columna de `v_room_board` |
|---|---|
| `stay.id` | `stay_id` |
| `stay.plate` | `masked_license_plate` para roles distintos de recepción y gerencia; `license_plate` para ellos (RN-07) |
| `stay.shiftCode` | `stay_shift_code` |
| `stay.checkInAt` | `check_in_at` |
| `stay.expectedCheckOutAt` | `scheduled_end_at` |
| `stay.remainingMinutes` (nuevo) | `remaining_minutes` |
| `stay.shiftAlert` (nuevo) | `shift_alert`: `ON_TIME`, `EXPIRING_SOON` o `EXPIRED` |
| `reservation.expectedArrivalAt` | `expected_arrival_at` |
| `reservation.expiresAt` | `expected_arrival_at` + tolerancia de inasistencia de la configuración |
| `housekeeper` | Nombre de la camarera de la `cleaning_task` abierta de la habitación (cuando exista limpieza) |
| `maintenanceNote` | `maintenance_note` (ya se envía) |

```json
"stay": {
  "id": 503, "plate": "P-***812", "shiftCode": "3H",
  "checkInAt": "2026-12-17T14:52:00Z", "expectedCheckOutAt": "2026-12-17T17:52:00Z",
  "remainingMinutes": 12, "shiftAlert": "EXPIRING_SOON"
}
```

El frontend ya usa `shiftAlert` para el color y la lista de alertas, así el umbral sale de
`shift_alert_minutes` y no del código. Si no llega, usa 15 minutos de respaldo. El tiempo
restante en pantalla se recalcula con `expectedCheckOutAt` para que avance entre consultas.

### Fuente de actualización

Hoy el frontend vuelve a pedir el tablero cada 15 s y al regresar a la pestaña, con lo que una
entrada, salida, limpieza, falla o reserva hecha en otra sesión aparece sin recargar. Si el equipo
agrega eventos del servidor (SSE en `GET /api/rooms/events`, con el token en el encabezado
`Authorization` usando `fetch` y no `EventSource`), basta con que cada evento diga qué habitación
cambió para que el frontend recargue de inmediato.
