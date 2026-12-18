# Contrato propuesto: historial de cobros y anulación de pagos

Pantalla **Cobros** (Recepcionista y Gerente, módulo 4). Servicio en `src/api/charges.js`.
Mientras `CHARGES_CONNECTED` sea `false` todo usa datos simulados, incluida la anulación, para
no mandar `id` de ejemplo al backend.

Tablas: `charge`, `payment` (V8). Los registros no se borran: se anulan (RN-08, trigger `fn_prevent_delete`).

## Ya existe: anular un pago

### `POST /api/payments/{paymentId}/void`

Sin cuerpo. Solo mientras la caja del pago siga abierta; recepción en su caja, gerencia en su
sucursal. Responde `{ payment, receipt, balanceDue }`. El pago deja de contar para el saldo y
para el efectivo esperado. Errores que muestra la pantalla: 409 caja cerrada o pago ya anulado, 403.

## Falta

### `GET /api/charges?status=ISSUED&from=&to=&page=0&size=15`

Recepción: cobros de su caja abierta. Gerencia: los de su sucursal. Del más reciente al más antiguo.

```json
{
  "content": [
    {
      "chargeId": 41, "receiptNumber": "CHG-00000000000000A1", "chargedAt": "2026-12-17T18:00:00Z",
      "roomNumber": "105", "roomType": "Estándar", "cashierName": "Recepción 1",
      "total": 180.00, "balanceDue": 0.00, "status": "ISSUED",
      "payments": [ { "paymentId": 301, "method": "Efectivo", "amount": 180.00, "voided": false, "paidAt": "…" } ]
    }
  ],
  "page": 0, "size": 15, "totalElements": 1, "totalPages": 1, "first": true, "last": true
}
```

### `GET /api/charges/{chargeId}`

El comprobante completo para reimprimirlo: los mismos campos que devuelve el cobro de la salida
(`contrato-api-salida-cobro.md`: turno, tiempo extra, consumos, descuento, anticipo y total) más
`payments` con `voided` y `balanceDue`.
