# Contrato propuesto: limpieza y fallas

Lo que necesitan las pantallas **Mis tareas** y **Reportar falla** (módulo 7, Camarera, en
teléfono). El frontend ya los consume en `src/api/housekeeping.js`; mientras no existan,
`HOUSEKEEPING_CONNECTED = false` y se usan datos simulados.

Tablas: `cleaning_task`, `fault_report` (V14). La placa del cliente nunca llega a este rol (RN-07).

## Creación y asignación de tareas (sin endpoint)

En la transacción del check-out el backend crea la `cleaning_task` de la habitación
(`stay_id` único) y la asigna a la camarera activa de la sucursal con menos tareas abiertas
(`assigned_by` nulo = asignación automática). Si no hay camareras activas, queda `PENDING`.
Si gerencia necesita reasignar, se puede agregar `PATCH /api/cleaning-tasks/{id}/assignee`.

## Mis tareas

### `GET /api/cleaning-tasks/mine`

Tareas abiertas de la camarera (`ASSIGNED`, `IN_PROGRESS`) y las terminadas hoy.

```json
[
  {
    "id": 81, "roomId": 3, "roomNumber": "103", "roomType": "Estándar",
    "status": "IN_PROGRESS",
    "createdAt": "2026-12-17T18:10:00Z", "assignedAt": "2026-12-17T18:11:00Z",
    "startedAt": "2026-12-17T18:18:00Z", "completedAt": null, "durationMinutes": null
  }
]
```

`durationMinutes = completedAt − startedAt`; es el dato del reporte de tiempo promedio de limpieza.

### `POST /api/cleaning-tasks/{id}/start`

`ASSIGNED → IN_PROGRESS` y guarda `startedAt`. 409 `cleaning_task_not_assigned` si ya empezó.

### `POST /api/cleaning-tasks/{id}/complete`

```json
{ "notes": "Faltan toallas" }
```

`IN_PROGRESS → COMPLETED`, guarda `completedAt` y pasa la habitación de `CLEANING` a `AVAILABLE`
(RN-03: no se vende hasta esta confirmación). 409 `cleaning_task_not_started` si no se empezó.
Solo la camarera asignada (403 para otras).

## Fallas

### `GET /api/housekeeping/rooms`

Habitaciones activas de la sucursal, sin datos de estancias: `[ { "id": 8, "number": "108", "roomType": "Jacuzzi" } ]`.

### `POST /api/fault-reports`

```json
{ "roomId": 8, "priority": "HIGH", "description": "El jacuzzi no tiene presión." }
```

Crea el `fault_report` `OPEN`. Si la habitación está `AVAILABLE` o `CLEANING` pasa a `MAINTENANCE`
con la descripción como `maintenance_note`; si está ocupada, se retira de venta al terminar la
limpieza. La respuesta incluye `roomStatus` para avisarlo en pantalla.

| Estado | `code` | Cuándo |
|---|---|---|
| 409 | `fault_already_open` | La habitación ya tiene una falla sin resolver |
| 400 | `invalid_request` | Sin descripción o prioridad inválida |

### `GET /api/fault-reports/mine`

Reportes de la camarera con `status` `OPEN`, `IN_REPAIR` o `RESOLVED`. La reparación la cierra
administración con el `DELETE /api/admin/rooms/{id}/maintenance` que ya existe.

## Supervisión de gerencia (pantalla Limpieza)

Gerente de la sucursal (403 para los demás). Respaldan la asignación del módulo 7.

### `GET /api/cleaning-tasks?status=PENDING,ASSIGNED,IN_PROGRESS,COMPLETED`

Tareas de la sucursal; las completadas, solo las de hoy. Mismos campos que `/mine` más
`housekeeperId` y `housekeeperName`.

### `GET /api/housekeepers`

Camareras activas de la sucursal con su carga: `[ { "id": 21, "fullName": "Rosa Pérez", "openTasks": 2 } ]`.

### `PATCH /api/cleaning-tasks/{id}/assignee`

```json
{ "housekeeperId": 22 }
```

Asigna o reasigna (`assigned_by` = gerente, `assigned_at` = ahora; `PENDING → ASSIGNED`).
409 `cleaning_task_already_completed` si ya terminó; 404 `housekeeper_not_found` si no es una camarera activa de la sucursal.

### `GET /api/fault-reports?status=OPEN|IN_REPAIR|RESOLVED`

Fallas de la sucursal con `reportedByName`.

### `PATCH /api/fault-reports/{id}/status`

```json
{ "status": "RESOLVED", "resolutionNotes": "Se cambió la bomba del jacuzzi." }
```

`OPEN → IN_REPAIR → RESOLVED` (o directo a `RESOLVED`). Al resolver guarda `resolved_by`,
`resolved_at` y las notas, y devuelve la habitación de `MAINTENANCE` a `AVAILABLE` si no tiene
otra falla abierta. 409 `invalid_fault_status` si el cambio no corresponde.
