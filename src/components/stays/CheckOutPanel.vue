<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ChargeBreakdown from '@/components/billing/ChargeBreakdown.vue'
import PaymentLines from '@/components/billing/PaymentLines.vue'
import ReceiptCard from '@/components/billing/ReceiptCard.vue'
import { CHECKOUT_CONNECTED, checkOut, getActiveStays, getCheckoutPreview, getPaymentMethods } from '@/api/checkout'
import { errorCode } from '@/api/http'
import { formatClock, formatMinutes, minutesUntil } from '@/utils/time'
import { useAuthStore } from '@/stores/auth'

const ERRORS = {
  orders_pending: 'La estancia tiene pedidos sin entregar. Cocina debe entregarlos o anularlos antes de cerrar la salida.',
  orders_not_ready_for_checkout:
    'La estancia tiene pedidos sin entregar. Cocina debe entregarlos o anularlos antes de cerrar la salida (RN-05).',
  checkout_balance_unpaid: 'El cobro quedó con saldo pendiente. Revisa en Cobros antes de volver a intentar.',
  cash_register_not_found: 'Tu caja está cerrada. Ábrela en Caja para poder cobrar.',
  cash_register_closed: 'Tu caja está cerrada. Ábrela en Caja para poder cobrar.',
  payment_total_mismatch: 'La suma de los pagos no coincide con el total. Revisa los montos.',
  stay_not_active: 'Esa estancia ya se cerró. La lista se actualizó.',
  stay_not_found: 'La estancia ya no existe.',
  forbidden: 'Solo recepción puede cerrar salidas de su sucursal.',
  network_error: 'No hay conexión con el servidor.',
}

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const stays = ref([])
const methods = ref([])
const loading = ref(true)
const listError = ref('')

const selectedId = ref(null)
const preview = ref(null)
const previewLoading = ref(false)
const previewError = ref('')

const payments = ref([])
const saving = ref(false)
const submitError = ref('')
const receipt = ref(null)

const selected = computed(() => stays.value.find((s) => s.id === selectedId.value))

async function loadStays() {
  stays.value = await getActiveStays()
}

onMounted(async () => {
  try {
    const [, methodList] = await Promise.all([loadStays(), getPaymentMethods()])
    methods.value = methodList
    // desde el tablero llega la habitación ocupada
    const roomId = Number(route.query.habitacion)
    const fromBoard = stays.value.find((s) => s.roomId === roomId)
    if (fromBoard) select(fromBoard.id)
  } catch (error) {
    listError.value = `No se pudieron cargar las estancias (${errorCode(error)}).`
  } finally {
    loading.value = false
  }
})

async function select(stayId) {
  selectedId.value = stayId
  submitError.value = ''
  await refreshPreview()
}

// El desglose depende de la hora: se vuelve a pedir antes de cobrar
async function refreshPreview() {
  previewLoading.value = true
  previewError.value = ''
  try {
    preview.value = await getCheckoutPreview(selectedId.value)
    const cash = methods.value.find((m) => m.isCash) ?? methods.value[0]
    payments.value = [{ paymentMethodId: cash.id, amount: Number(preview.value.total), receivedAmount: '', reference: '' }]
  } catch (error) {
    preview.value = null
    previewError.value = ERRORS[errorCode(error)] ?? `No se pudo calcular el cobro (${errorCode(error)}).`
  } finally {
    previewLoading.value = false
  }
}

async function confirm() {
  submitError.value = ''
  saving.value = true
  try {
    const result = await checkOut(
      selectedId.value,
      payments.value.map((p) => ({
        paymentMethodId: p.paymentMethodId,
        amount: Number(p.amount),
        receivedAmount: p.receivedAmount === '' ? null : Number(p.receivedAmount),
        reference: p.reference || null,
      })),
      preview.value,
    )
    receipt.value = { ...result, cashierName: result.cashierName ?? auth.user?.fullName ?? auth.user?.username }
  } catch (error) {
    const code = errorCode(error)
    submitError.value = ERRORS[code] ?? `No se pudo cerrar la salida (${code}). No se registró ningún cobro.`
    if (code === 'stay_not_active') {
      await loadStays()
      selectedId.value = null
      preview.value = null
    }
  } finally {
    saving.value = false
  }
}

async function nextCheckout() {
  receipt.value = null
  selectedId.value = null
  preview.value = null
  await loadStays()
}

function printReceipt() {
  window.print()
}

function timeLabel(stay) {
  const left = minutesUntil(stay.scheduledEndAt)
  return left >= 0 ? `Vence en ${formatMinutes(left)}` : `Vencido hace ${formatMinutes(-left)}`
}
</script>

<template>
  <div class="checkout">
    <p v-if="!CHECKOUT_CONNECTED" class="notice notice-warn no-print">
      Vista previa con datos de ejemplo: el backend todavía no publica la salida ni el cobro.
    </p>

    <!-- Salida cerrada -->
    <section v-if="receipt" class="done">
      <p class="notice notice-ok no-print" role="status">
        Salida registrada. La habitación {{ receipt.roomNumber }} pasó a En limpieza.
      </p>
      <ReceiptCard :receipt="receipt" />
      <div class="actions no-print">
        <button type="button" class="btn btn-secondary" @click="printReceipt">Imprimir comprobante</button>
        <button type="button" class="btn btn-secondary" @click="router.push({ name: 'habitaciones' })">
          Ir al tablero
        </button>
        <button type="button" class="btn btn-primary" @click="nextCheckout">Otra salida</button>
      </div>
    </section>

    <p v-else-if="loading" class="empty-state">Cargando estancias activas…</p>
    <p v-else-if="listError" class="notice notice-error">{{ listError }}</p>
    <p v-else-if="!stays.length" class="empty-state">No hay estancias activas en este momento.</p>

    <div v-else class="layout no-print">
      <section class="list" aria-label="Estancias activas">
        <button
          v-for="stay in stays"
          :key="stay.id"
          type="button"
          class="stay"
          :class="{ active: stay.id === selectedId, late: minutesUntil(stay.scheduledEndAt) < 0 }"
          @click="select(stay.id)"
        >
          <span class="room">{{ stay.roomNumber }}</span>
          <span class="info">
            <strong>{{ stay.plate ?? stay.anonymousCode }}</strong>
            <span>{{ stay.roomType }}, {{ stay.stayShiftName.toLowerCase() }} desde las {{ formatClock(stay.checkInAt) }}</span>
            <span class="time">{{ timeLabel(stay) }}</span>
          </span>
          <span v-if="stay.pendingOrders" class="tag tag-warn">{{ stay.pendingOrders }} en cocina</span>
        </button>
      </section>

      <section class="panel detail">
        <p v-if="!selected" class="muted">Elige una estancia para calcular su cobro.</p>
        <p v-else-if="previewLoading" class="muted">Calculando el cobro…</p>
        <p v-else-if="previewError" class="notice notice-error">{{ previewError }}</p>

        <template v-else-if="preview">
          <header class="detail-head">
            <div>
              <h2>Habitación {{ preview.roomNumber }}</h2>
              <p class="muted">
                Entró a las {{ formatClock(preview.checkInAt) }}, lleva {{ formatMinutes(preview.stayedMinutes) }}.
              </p>
            </div>
            <button type="button" class="text-btn" @click="refreshPreview">Recalcular</button>
          </header>

          <p v-if="preview.pendingOrders" class="notice notice-warn" role="alert">
            Tiene {{ preview.pendingOrders }} pedido(s) en cocina. No se puede cerrar la estancia con consumos sin cobrar:
            deben entregarse para incluirlos o anularse.
          </p>

          <ChargeBreakdown :charge="preview" :total-label="preview.approximate ? 'Total estimado' : 'Total a cobrar'" />
          <p v-if="preview.approximate" class="muted small">
            Estimado con la tarifa real y los pedidos entregados. El descuento por visitas y el anticipo de una reserva
            los aplica el servidor al cobrar; el comprobante muestra el monto final.
          </p>

          <h3>Pago</h3>
          <PaymentLines
            v-model="payments"
            :total="Number(preview.total)"
            :methods="methods"
            :allow-split="!CHECKOUT_CONNECTED"
            :editable-amount="!CHECKOUT_CONNECTED"
          />

          <p v-if="submitError" class="notice notice-error" role="alert">{{ submitError }}</p>

          <button type="button" class="btn btn-primary btn-block" :disabled="saving" @click="confirm">
            {{ saving ? 'Cerrando salida…' : 'Cobrar y cerrar salida' }}
          </button>
        </template>
      </section>
    </div>
  </div>
</template>

<style scoped>
.checkout {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.layout {
  display: grid;
  grid-template-columns: minmax(260px, 340px) 1fr;
  gap: 20px;
  align-items: start;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.stay {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.stay:hover {
  border-color: var(--crimson);
}

.stay.active {
  border-color: var(--crimson);
  background: var(--crimson-soft);
}

.stay:focus-visible {
  outline: none;
  box-shadow: 0 0 0 4px var(--crimson-ring);
}

.room {
  min-width: 52px;
  font-size: 22px;
  font-weight: 800;
}

.info {
  display: flex;
  flex: 1;
  flex-direction: column;
  font-size: 13px;
  color: var(--ink-2);
}

.info strong {
  color: var(--ink);
  font-size: 15px;
  letter-spacing: 0.03em;
}

.late .time {
  color: var(--danger);
  font-weight: 700;
}

.detail {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.detail-head h2 {
  font-size: 22px;
}

.detail-head p,
.detail h3 {
  margin: 0;
}

.detail h3 {
  font-size: 17px;
}

.small {
  margin: -6px 0 0;
  font-size: 13px;
}

.done {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

@media (max-width: 900px) {
  .layout {
    grid-template-columns: 1fr;
  }
}
</style>
