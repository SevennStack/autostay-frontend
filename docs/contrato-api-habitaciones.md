# Contrato: habitaciones del tablero

> **Estado:** implementado en el backend (`develop`). La respuesta real viene **paginada**
> (`content`, `page`, `size`, `totalElements`, `totalPages`, `first`, `last`); el frontend pide
> todas las páginas de la sucursal. `stay`, `reservation` y `housekeeper` llegan en `null`
> hasta que se integren estancias, reservas y limpieza.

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
