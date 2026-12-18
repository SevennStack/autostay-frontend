# Contrato: salida, cobro y comprobante

Pestaña **Salida** de "Entradas y salidas" (módulos 2 y 4, Recepcionista). Servicio en `src/api/checkout.js`.

## Ya existe en el backend (PR #52)

### `POST /api/stays/{stayId}/check-out`

```json
{ "paymentMethodCode": "CASH" }
```

En una transacción el servidor calcula el cobro (turno, tiempo extra RN-02, consumos RN-05,
descuento RN-07 y anticipo RN-04), registra el pago completo en la caja abierta, cierra la estancia
y pasa la habitación a `CLEANING` (RN-03). Responde
`{ stayId, roomId, status, checkOutAt, charge: { chargeId, receiptNumber, shiftPrice, overtimeMinutes,
overtimeIntervals, overtimeCharge, consumptionAmount, visitCount, discountPercentage, discountAmount,
appliedDeposit, total }, paymentReceiptNumber, balanceDue }`.

El comprobante de la pantalla se arma con esos valores. Como el pago es uno solo, la opción
"Dividir el pago" se oculta con el backend real.

| Estado | `code` | Cómo lo muestra la pantalla |
|---|---|---|
| 409 | `orders_not_ready_for_checkout` | Pedidos sin entregar: cocina debe entregarlos o anularlos (RN-05) |
| 404 | sin caja abierta | "Tu caja está cerrada" |
| 409 | `stay_not_active` | La estancia ya se cerró; se recarga la lista |

Las estancias activas se leen del tablero (`GET /api/rooms`) y sus pedidos de `GET /api/stays/{id}/orders`.

Probado con el backend local: la 101 (estándar, 3 h, vencida 7 h 38 min, con un club sándwich
entregado) se cobró por Q485 (Q120 + 31 fracciones Q310 + Q55). La estancia quedó `COMPLETED`, la
habitación `CLEANING` y el pedido ligado al cobro.

## Lo que falta en el backend

### 1. Vista previa del cobro (`CHECKOUT_PREVIEW_CONNECTED = false`)

Hoy el desglose antes de cobrar se estima con `POST /api/pricing/quote` (real) y los pedidos
entregados; el descuento por visitas y el anticipo solo aparecen en el comprobante. Para mostrarlos
antes de cobrar:

### `GET /api/stays/{id}/checkout-preview`

La misma forma que `charge` de la respuesta del check-out, calculada a la hora del servidor y sin
registrar nada, más `stayedMinutes`, `graceMinutes`, `intervalMinutes`, `overtimeHourlyRate`,
`consumptionLines` y `pendingOrders`.

### 2. `GET /api/payment-methods`

Mientras no exista se usan los códigos sembrados (`CASH`, `CARD`, `TRANSFER`).

### 3. Pago dividido (opcional)

Para pagar parte en efectivo y parte con tarjeta: que el check-out acepte varios métodos o deje el
cobro emitido para registrar pagos con `POST /api/payments/charges/{chargeId}`, que ya existe.
