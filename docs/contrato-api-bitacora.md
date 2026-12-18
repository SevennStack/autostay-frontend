# Contrato propuesto: bitácora de auditoría

Lo que necesita la pantalla **Bitácora** (solo Gerente; 403 para los demás). La tabla
`audit_log` y sus triggers ya existen (V15); falta publicarla. El frontend la consume en
`src/api/audit.js` con `AUDIT_CONNECTED = false` mientras tanto.

## `GET /api/audit-log?tableName=&operation=&from=&to=&recordId=&page=0&size=20`

Paginado, del más reciente al más antiguo. `tableName`: `stay`, `charge`, `payment`,
`cash_register_shift`, `cash_register_reopening`, `reservation`, `customer_order`,
`customer_order_item`, `rate`, `overtime_rate`. `operation`: `INSERT` o `UPDATE`.

```json
{
  "content": [
    {
      "id": 8990, "loggedAt": "2026-12-17T18:32:05Z",
      "userName": "Recepción 1", "userRole": "Recepcionista",
      "operation": "UPDATE", "tableName": "stay", "recordId": 503,
      "oldValues": { "status": "ACTIVE", "check_out_at": null },
      "newValues": { "status": "COMPLETED", "check_out_at": "2026-12-17T18:32:05Z" }
    }
  ],
  "page": 0, "size": 20, "totalElements": 1, "totalPages": 1, "first": true, "last": true
}
```

- `userName` y `userRole` nulos cuando lo hizo un proceso automático (por ejemplo, la inasistencia de una reserva).
- Para que `user_id` quede registrado, el backend debe hacer `SET LOCAL app.user_id = ?` en cada transacción, como espera `fn_write_audit_log`.
- La bitácora es de solo lectura: no hay `PUT` ni `DELETE` (trigger `fn_protect_audit_log`, RN-08).
