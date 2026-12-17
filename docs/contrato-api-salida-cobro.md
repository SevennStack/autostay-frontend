# Contrato propuesto: salida, cobro y comprobante

Lo que necesita la pestaña **Salida** de "Entradas y salidas" (módulos 2 y 4, Recepcionista).
El frontend ya consume estos endpoints en `src/api/checkout.js`; mientras no existan,
`CHECKOUT_CONNECTED = false` y se usan datos simulados con la misma forma.

Tablas que respaldan el contrato: `stay`, `charge`, `payment`, `payment_method`,
`customer_order` y `cash_register_shift` (V6, V7, V8 y V11).

## 1. Estancias activas

### `GET /api/stays?status=ACTIVE&page=0&size=100`

Roles: Recepcionista (su sucursal) y Gerente. Paginado como el resto de la API.

```json
{
  "content": [
    {
      "id": 503, "roomId": 4, "roomNumber": "104", "roomType": "Estándar",
      "plate": "P-***812", "anonymousCode": null,
      "stayShiftCode": "3H", "stayShiftName": "3 horas",
      "checkInAt": "2026-12-17T14:52:00Z", "scheduledEndAt": "2026-12-17T17:52:00Z",
      "pendingOrders": 0
    }
  ],
  "page": 0, "size": 100, "totalElements": 1, "totalPages": 1, "first": true, "last": true
}
```

- `plate` ya enmascarada según el rol (RN-07, `fn_mask_license_plate` de V18).
- `pendingOrders`: pedidos de la estancia en `PENDING` o `PREPARING`.

## 2. Vista previa del cobro

### `GET /api/stays/{id}/checkout-preview`

Calcula el cobro a la hora del servidor **sin registrar nada**. Es lo que se muestra antes de
cobrar y lo que el frontend pinta tal cual, sin recalcular.

```json
{
  "stayId": 503, "roomNumber": "104", "roomType": "Estándar",
  "plate": "P-***812", "anonymousCode": null,
  "stayShiftCode": "3H", "stayShiftName": "3 horas",
  "checkInAt": "2026-12-17T14:52:00Z", "scheduledEndAt": "2026-12-17T17:52:00Z",
  "calculatedAt": "2026-12-17T18:32:00Z",
  "stayedMinutes": 220,
  "graceMinutes": 10, "overtimeMinutes": 40, "overtimeIntervals": 3, "intervalMinutes": 15,
  "overtimeHourlyRate": 40.00, "shiftPrice": 120.00, "surchargePercentage": 0,
  "overtimeCharge": 30.00,
  "consumptionAmount": 0.00,
  "consumptionLines": [ { "orderId": 71, "name": "Cerveza nacional", "quantity": 2, "subtotal": 40.00 } ],
  "pendingOrders": 0,
  "visitsThisMonth": 1, "discountPercentage": 0, "discountAmount": 0.00,
  "appliedDeposit": 0.00,
  "total": 150.00
}
```

- `shiftPrice` ya incluye el recargo de viernes a domingo (`surchargePercentage`), igual que `charge.shift_price`.
- Tiempo extra según RN-02 con la tarifa y el recargo guardados en la estancia al entrar.
- `consumptionLines` solo con pedidos `DELIVERED` aún sin `charge_id` (RN-05).
- Descuento del 10 % desde la 5.ª visita del mes (RN-07).
- `appliedDeposit`: anticipo de la reserva, si la estancia vino de una (RN-04).
- `total = shiftPrice + overtimeCharge + consumptionAmount − discountAmount − appliedDeposit`, la misma restricción de `charge`.

Ejemplo de la demo: 3 h 40 min en un turno de 3 h estándar entre semana → 3 fracciones,
Q30 de tiempo extra, total Q150.

## 3. Métodos de pago

### `GET /api/payment-methods`

```json
[
  { "id": 1, "code": "CASH", "name": "Efectivo", "isCash": true },
  { "id": 2, "code": "CARD", "name": "Tarjeta", "isCash": false },
  { "id": 3, "code": "TRANSFER", "name": "Transferencia", "isCash": false }
]
```

## 4. Cerrar la salida con su cobro

### `POST /api/stays/{id}/check-out`

Roles: Recepcionista con caja abierta. En una sola transacción: recalcula el cobro, crea el
`charge` y los `payment`, marca los pedidos como cobrados, cierra la estancia (`COMPLETED`),
pasa la habitación a `CLEANING` y crea la tarea de limpieza (RN-03).

```json
{
  "payments": [
    { "paymentMethodId": 1, "amount": 100.00, "receivedAmount": 200.00, "reference": null },
    { "paymentMethodId": 2, "amount": 50.00, "receivedAmount": null, "reference": "123456" }
  ]
}
```

- La suma de `amount` debe ser igual al total recalculado.
- `receivedAmount` solo para efectivo, para devolver el cambio.
- `reference` opcional; si falta, el servidor simula una autorización.

Respuesta 201: el comprobante, con todos los campos de la vista previa más:

```json
{
  "chargeId": 88, "receiptNumber": "C-001043", "chargedAt": "2026-12-17T18:32:05Z",
  "cashierName": "Recepción 1",
  "payments": [
    { "method": "Efectivo", "isCash": true, "amount": 100.00, "receivedAmount": 200.00, "change": 100.00, "reference": null },
    { "method": "Tarjeta", "isCash": false, "amount": 50.00, "receivedAmount": 50.00, "change": 0, "reference": "123456" }
  ]
}
```

### Errores

| Estado | `code` | Cuándo |
|---|---|---|
| 409 | `orders_pending` | Hay pedidos sin entregar ni anular (RN-05, escenario de la demo) |
| 409 | `cash_register_closed` | La recepcionista no tiene caja abierta |
| 409 | `stay_not_active` | Otra recepcionista ya cerró la estancia |
| 400 | `payment_total_mismatch` | Los pagos no suman el total |
| 403 | `forbidden` | Rol sin permiso o sucursal ajena |
| 404 | `stay_not_found` | La estancia no existe |

Todo queda en `audit_log` por los triggers de V15 (RN-08).
