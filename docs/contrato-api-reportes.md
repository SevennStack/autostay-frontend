# Contrato propuesto: reportes y panel gerencial

Lo que necesita la pantalla **Reportes** (módulo 9, solo Gerente; 403 para cualquier otro rol,
incluido el escenario de la camarera que intenta abrir ingresos). El frontend ya los consume en
`src/api/reports.js`; mientras no existan, `REPORTS_CONNECTED = false` y se usan datos simulados.

Todos los reportes se calculan con consultas sobre la base (no en memoria) y reciben los mismos filtros:

| Parámetro | Tipo | Notas |
|---|---|---|
| `branchId` | entero, opcional | Sin él, todas las sucursales |
| `from`, `to` | fecha `YYYY-MM-DD` | Rango inclusivo en hora local del negocio |

La exportación la hace el frontend: CSV con los mismos datos y PDF con el diálogo de impresión.
Si el equipo prefiere exportar en el servidor, basta con aceptar `?format=csv` en cada ruta.

Índices que ya existen para estas consultas (V17): `idx_stay_check_in_at`, `idx_charge_charged_at`,
`idx_cash_register_shift_branch_opened`, `idx_room_status_history_room_date`.

## `GET /api/reports/occupancy`

Porcentaje de horas vendidas sobre horas disponibles por sucursal y tipo.

```json
{ "rows": [ { "branchName": "Sucursal Central", "roomType": "Estándar", "soldHours": 1785, "availableHours": 2880, "occupancyPercentage": 62.0 } ] }
```

## `GET /api/reports/revenue`

Cobros emitidos (`charge` `ISSUED`) más anticipos, sin anulados.

```json
{
  "byStaffShift": [ { "staffShift": "Noche", "amount": 147600.00 } ],
  "byBranch": [ { "branchName": "Sucursal Central", "amount": 316500.00 } ],
  "byPaymentMethod": [ { "method": "Efectivo", "amount": 174000.00 } ]
}
```

## `GET /api/reports/rotation`

Promedio de estancias por habitación al día.

```json
{ "rows": [ { "branchName": "Sucursal Central", "roomType": "Estándar", "rooms": 4, "stays": 231, "staysPerRoomPerDay": 3.4 } ] }
```

## `GET /api/reports/peak-hours`

Check-ins por día de la semana (1 = lunes) y franja de dos horas (`startHour` 0, 2, …, 22).

```json
{ "cells": [ { "dayOfWeek": 6, "startHour": 22, "checkIns": 59 } ] }
```

## `GET /api/reports/cleaning-times`

Promedio de `completed_at − started_at` de `cleaning_task` completadas.

```json
{
  "byHousekeeper": [ { "housekeeperName": "Rosa P.", "tasks": 132, "averageMinutes": 21.4 } ],
  "byRoomType": [ { "roomType": "Suite", "tasks": 58, "averageMinutes": 33.1 } ]
}
```

## `GET /api/reports/consumption`

```json
{
  "topProducts": [ { "productName": "Cerveza nacional", "quantity": 276, "amount": 5520.00 } ],
  "stockAlerts": [ { "branchName": "Sucursal Central", "productName": "Alitas BBQ", "stock": 4, "minimumStock": 6 } ]
}
```

## `GET /api/reports/rankings`

Las tres clasificaciones del panel, con los mismos filtros.

```json
{
  "topRooms": [ { "roomNumber": "204", "roomType": "Suite", "branchName": "Sucursal Central", "revenue": 32130.00 } ],
  "topHours": [ { "label": "Sábado 22:00 a 00:00", "checkIns": 54 } ],
  "topCashiers": [ { "cashierName": "Recepción 2", "closings": 21, "accumulatedDifference": 0.00 } ]
}
```

- `topRooms`: de mayor a menor ingreso acumulado.
- `topHours`: de mayor a menor número de check-ins.
- `topCashiers`: de menor a mayor diferencia acumulada (suma de `|difference|` de sus cierres).
