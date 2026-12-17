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

Sigue el diseño que ya tiene el backend: `BillingUseCase.createCharge` (interno) emite el cobro y
los pagos se registran aparte con `POST /api/payments/charges/{chargeId}`, que **ya existe**.

### `POST /api/stays/{id}/check-out` (falta)

Roles: Recepcionista con caja abierta. Sin cuerpo: todo lo decide el servidor. En una
transacción: bloquea la estancia, rechaza pedidos sin entregar (RN-05), obtiene la caja abierta,
toma consumos y anticipo de sus módulos y llama a `createCharge`. Responde 201 con el cobro
emitido (los mismos campos de la vista previa más `chargeId`, `receiptNumber`, `chargedAt` y
`cashierName`).

### `POST /api/payments/charges/{chargeId}` (ya existe)

El frontend registra cada método de pago:

```json
{ "amount": 100.00, "paymentMethodCode": "CASH", "cashRegisterShiftId": 12 }
```

Respuesta 201: `{ payment, receipt: { paymentReceiptNumber, chargeReceiptNumber, … }, balanceDue }`.

Cuando `balanceDue` llega a 0, el backend completa la salida: `check_out_at`, estancia
`COMPLETED`, habitación `CLEANING` y tarea de limpieza (RN-03). Si el equipo prefiere un paso
explícito, basta con `POST /api/stays/{id}/complete` después del último pago.

El cambio en efectivo lo muestra el frontend con lo recibido; no se manda al servidor.

### `GET /api/payment-methods` (falta)

Mientras no exista, el frontend usa los códigos sembrados en `payment_method` (`CASH`, `CARD`, `TRANSFER`).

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
