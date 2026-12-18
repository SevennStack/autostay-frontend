<script setup>
import ChargeBreakdown from './ChargeBreakdown.vue'
import { formatQ } from '@/utils/money'

// Comprobante simulado (no es factura electrónica). Se imprime con el diálogo del navegador.
defineProps({
  receipt: { type: Object, required: true },
})

function formatDateTime(iso) {
  return new Date(iso).toLocaleString('es-GT', { dateStyle: 'medium', timeStyle: 'short', hour12: false })
}
</script>

<template>
  <article class="receipt print-area">
    <header class="head">
      <div>
        <p class="brand">AutoStay</p>
        <h2>Comprobante de pago</h2>
        <p class="number">{{ receipt.receiptNumber }}</p>
        <p class="muted">Comprobante simulado, sin validez fiscal.</p>
      </div>
      <p class="date">{{ formatDateTime(receipt.chargedAt) }}</p>
    </header>

    <dl class="meta">
      <div>
        <dt>Habitación</dt>
        <dd>{{ receipt.roomNumber }}, {{ receipt.roomType }}</dd>
      </div>
      <div>
        <dt>Cliente</dt>
        <dd>{{ receipt.plate ?? receipt.anonymousCode ?? '—' }}</dd>
      </div>
      <div>
        <dt>Estancia</dt>
        <dd v-if="receipt.checkInAt">{{ formatDateTime(receipt.checkInAt) }} a {{ formatDateTime(receipt.calculatedAt) }}</dd>
        <dd v-else>Salida {{ formatDateTime(receipt.calculatedAt) }}</dd>
      </div>
      <div>
        <dt>Atendió</dt>
        <dd>{{ receipt.cashierName }}</dd>
      </div>
    </dl>

    <ChargeBreakdown :charge="receipt" total-label="Total pagado" />

    <table class="paid">
      <caption>Pagos</caption>
      <tbody>
        <tr v-for="(payment, index) in receipt.payments" :key="index" :class="{ voided: payment.voided }">
          <td>
            {{ payment.method }}
            <small v-if="payment.voided" class="voided-label">Anulado, no cuenta para el total</small>
            <small v-if="payment.reference">Autorización {{ payment.reference }}</small>
            <small v-if="payment.change > 0">
              Recibido {{ formatQ(payment.receivedAmount) }}, cambio {{ formatQ(payment.change) }}
            </small>
          </td>
          <td class="num">{{ formatQ(payment.amount) }}</td>
        </tr>
      </tbody>
    </table>
  </article>
</template>

<style scoped>
.receipt {
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 560px;
  padding: 26px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--surface);
}

.head {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 18px;
  border-bottom: 1px dashed var(--line);
}

.number {
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
  overflow-wrap: anywhere;
}

.head p {
  margin: 0;
}

.brand {
  color: var(--coral);
  font-weight: 800;
}

.head h2 {
  margin: 2px 0;
  font-size: 22px;
}

.muted {
  font-size: 13px;
}

.date {
  flex: none;
  color: var(--ink-2);
  font-size: 14px;
  text-align: right;
  white-space: nowrap;
}

.meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
}

.meta dt {
  color: var(--ink-2);
  font-size: 13px;
}

.meta dd {
  margin: 0;
  font-weight: 600;
}

.paid {
  width: 100%;
  border-collapse: collapse;
}

.paid caption {
  padding-bottom: 6px;
  font-weight: 700;
  text-align: left;
}

.paid td {
  padding: 8px 0;
  border-top: 1px solid var(--line);
}

.paid small {
  display: block;
  color: var(--ink-2);
  font-size: 13px;
}

.voided td {
  color: var(--ink-2);
}

.voided .num {
  text-decoration: line-through;
}

.voided-label {
  color: var(--danger) !important;
  font-weight: 700;
}

.num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

@media print {
  .receipt {
    max-width: none;
    border: none;
    background: #fff;
    color: #000;
  }
}
</style>
