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

## Lo que falta en el backend

### 1. Error al listar como gerente (corrección de una línea)

`GET /api/cash-registers` sin `userId` lanza `NullPointerException` en
`CashRegisterUseCase.list` (línea 99): el ternario mezcla `int` con `Integer` y hace unboxing de
`query.userId()` nulo. Al gerente le responde 401 y el frontend lo devuelve al login.

```java
Integer userFilter = actor.role() == Role.RECEPTIONIST ? Integer.valueOf(actor.userId()) : query.userId();
```

### 2. Sembrar `staff_shift`

Ninguna migración inserta los turnos del personal, así que abrir caja responde
`staff_shift_not_found`. El frontend espera estos `id`:

```sql
INSERT INTO staff_shift (name, start_time, end_time) VALUES
    ('MORNING', '06:00', '14:00'), ('AFTERNOON', '14:00', '22:00'), ('NIGHT', '22:00', '06:00')
ON CONFLICT (name) DO NOTHING;
```

### 3. `GET /api/staff-shifts` (`STAFF_SHIFTS_CONNECTED = false`)

Catálogo para elegir el turno al abrir. Mientras no exista, el frontend usa los tres de arriba.

```json
[ { "id": 1, "name": "MORNING", "startTime": "06:00:00", "endTime": "14:00:00" } ]
```

### 4. `GET /api/cash-registers/{id}/summary` (`CASH_SUMMARY_CONNECTED = false`)

Para mostrar a la recepcionista los cobros de su turno y el efectivo esperado **antes** de cerrar.
Mientras no exista, la pantalla muestra la caja sin totales y el esperado aparece al cerrar.

```json
{
  "...": "los mismos campos de CashRegisterResponse",
  "methods": [ { "method": "Efectivo", "isCash": true, "count": 9, "amount": 1240.00 } ],
  "chargesCount": 14, "totalCharged": 2100.00, "expectedCash": 1740.00
}
```

### 5. Campos extra en `CashRegisterResponse` (opcionales)

- `cashierName`: nombre del usuario. Sin él, la lista de gerencia muestra "Usuario {userId}".
- `reopenings`: `[{ "managerName", "reopenedAt", "reason", "previousDifference" }]` desde
  `cash_register_reopening`, para el historial de reaperturas.
