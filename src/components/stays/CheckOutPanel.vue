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
import { formatQ } from '@/utils/money'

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

const search = ref('')
const filter = ref('ALL')
const ALERT_MINUTES = 15

// urgencia de cada estancia: vencida, por vencer o en tiempo
function urgency(stay) {
  const left = minutesUntil(stay.scheduledEndAt)
  if (left < 0) return 'late'
  if (left <= ALERT_MINUTES) return 'soon'
  return 'ok'
}

const counts = computed(() => {
  const c = { ALL: stays.value.length, late: 0, soon: 0, ok: 0 }
  for (const stay of stays.value) c[urgency(stay)]++
  return c
})

// las más vencidas primero; el buscador encuentra por habitación, placa o código
const visibleStays = computed(() => {
  const text = search.value.trim().toLowerCase()
  return stays.value
    .filter((s) => filter.value === 'ALL' || urgency(s) === filter.value)
    .filter((s) => !text || [s.roomNumber, s.plate, s.anonymousCode].some((v) => v?.toLowerCase().includes(text)))
    .sort((a, b) => new Date(a.scheduledEndAt) - new Date(b.scheduledEndAt))
})

const FILTERS = [
  { id: 'ALL', label: 'Todas' },
  { id: 'late', label: 'Vencidas' },
  { id: 'soon', label: 'Por vencer' },
  { id: 'ok', label: 'En tiempo' },
]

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

// Línea de tiempo de la estancia: parte dentro del turno y parte de tiempo extra
const timeline = computed(() => {
  const stay = selected.value
  if (!stay) return null
  const start = new Date(stay.checkInAt).getTime()
  const end = new Date(stay.scheduledEndAt).getTime()
  const now = Date.now()
  const total = Math.max(now, end) - start
  const shiftPct = ((end - start) / total) * 100
  const nowPct = ((now - start) / total) * 100
  return {
    late: now > end,
    shiftPct,
    nowPct,
    overMinutes: Math.max(0, Math.round((now - end) / 60_000)),
    leftMinutes: Math.max(0, Math.round((end - now) / 60_000)),
  }
})

function clientLabel(stay) {
  return stay.plate ?? (stay.anonymousCode === 'Sin placa' ? 'Código anónimo' : stay.anonymousCode)
}

const changeDue = computed(() => (receipt.value?.payments ?? []).reduce((sum, p) => sum + (Number(p.change) || 0), 0))

// Tras cerrar una salida: las tres estancias más urgentes que quedan
const nextStays = computed(() =>
  stays.value
    .filter((s) => s.id !== receipt.value?.stayId && s.roomNumber !== receipt.value?.roomNumber)
    .sort((a, b) => new Date(a.scheduledEndAt) - new Date(b.scheduledEndAt))
    .slice(0, 3),
)

async function goTo(stayId) {
  await nextCheckout()
  if (stays.value.some((s) => s.id === stayId)) await select(stayId)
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
      <ReceiptCard :receipt="receipt" class="done-receipt" />

      <aside class="panel done-side no-print" aria-live="polite">
        <header class="done-head">
          <span class="check" aria-hidden="true">✓</span>
          <div>
            <h2>Salida cerrada</h2>
            <p class="muted">Habitación {{ receipt.roomNumber }}, {{ formatClock(receipt.calculatedAt ?? new Date().toISOString()) }}</p>
          </div>
        </header>

        <div class="paid">
          <span class="label">Cobrado</span>
          <strong>{{ formatQ(Number(receipt.total)) }}</strong>
          <span v-if="changeDue > 0" class="change">Entrega {{ formatQ(changeDue) }} de cambio</span>
        </div>

        <ol class="steps">
          <li class="ok">Cobro registrado en tu caja</li>
          <li class="ok">La habitación {{ receipt.roomNumber }} pasó a En limpieza</li>
          <li>Limpieza la toma de la cola de camareras</li>
        </ol>

        <div v-if="nextStays.length" class="next">
          <h3>Siguientes por cobrar</h3>
          <button v-for="stay in nextStays" :key="stay.id" type="button" class="next-stay" :class="urgency(stay)" @click="goTo(stay.id)">
            <strong>{{ stay.roomNumber }}</strong>
            <span>{{ timeLabel(stay) }}</span>
          </button>
        </div>

        <div class="done-actions">
          <button type="button" class="btn btn-primary btn-block" @click="nextCheckout">Otra salida</button>
          <button type="button" class="btn btn-secondary btn-block" @click="printReceipt">Imprimir comprobante</button>
          <button type="button" class="btn btn-secondary btn-block" @click="router.push({ name: 'habitaciones' })">
            Ir al tablero
          </button>
        </div>
      </aside>
    </section>

    <p v-else-if="loading" class="empty-state">Cargando estancias activas…</p>
    <p v-else-if="listError" class="notice notice-error">{{ listError }}</p>
    <p v-else-if="!stays.length" class="empty-state">No hay estancias activas en este momento.</p>

    <div v-else class="layout no-print" :class="{ picking: !selected }">
      <section class="list" aria-label="Estancias activas">
        <div class="list-tools">
          <input v-model="search" class="input" type="search" placeholder="Habitación, placa o código" aria-label="Buscar estancia" />
          <div class="filters" role="group" aria-label="Filtrar por vencimiento">
            <button
              v-for="f in FILTERS"
              :key="f.id"
              type="button"
              class="filter"
              :class="[f.id, { active: filter === f.id }]"
              @click="filter = f.id"
            >
              {{ f.label }} <b>{{ counts[f.id] }}</b>
            </button>
          </div>
        </div>

        <p v-if="!visibleStays.length" class="muted none">Ninguna estancia coincide.</p>
        <div class="stay-scroll">
          <button
            v-for="stay in visibleStays"
            :key="stay.id"
            type="button"
            class="stay"
            :class="[urgency(stay), { active: stay.id === selectedId }]"
            @click="select(stay.id)"
          >
            <span class="card-top">
              <span class="room">{{ stay.roomNumber }}</span>
              <span class="time">{{ timeLabel(stay) }}</span>
            </span>
            <span class="info">
              <strong>{{ clientLabel(stay) }}</strong>
              <span>{{ stay.roomType }}, {{ stay.stayShiftName.toLowerCase() }} desde las {{ formatClock(stay.checkInAt) }}</span>
            </span>
            <span v-if="stay.pendingOrders" class="tag tag-warn">{{ stay.pendingOrders }} en cocina</span>
          </button>
        </div>
      </section>

      <section v-if="selected" class="detail">
        <nav class="detail-nav">
          <button type="button" class="text-btn" @click="selectedId = null">Volver a la lista</button>
          <button type="button" class="text-btn" :disabled="previewLoading" @click="refreshPreview">Recalcular</button>
        </nav>

        <div class="detail-grid">
          <aside class="panel stay-card" :class="urgency(selected)">
            <div class="stay-hero">
              <div>
                <span class="label">Habitación</span>
                <strong class="hero-num">{{ selected.roomNumber }}</strong>
                <span class="muted">{{ selected.roomType }}</span>
              </div>
              <div v-if="selected.garageNumber" class="hero-side">
                <span class="label">Garaje</span>
                <strong>{{ selected.garageNumber }}</strong>
              </div>
            </div>

            <dl class="facts">
              <div>
                <dt>Cliente</dt>
                <dd>{{ clientLabel(selected) }}</dd>
              </div>
              <div>
                <dt>Turno</dt>
                <dd>{{ selected.stayShiftName }}</dd>
              </div>
            </dl>

            <div v-if="timeline" class="tl">
              <div class="tl-track" aria-hidden="true">
                <span class="tl-shift" :style="{ width: `${timeline.late ? timeline.shiftPct : timeline.nowPct}%` }"></span>
                <span v-if="timeline.late" class="tl-over" :style="{ left: `${timeline.shiftPct}%` }"></span>
              </div>
              <div class="tl-marks">
                <span><small>Entrada</small>{{ formatClock(selected.checkInAt) }}</span>
                <span class="tl-end"><small>{{ timeline.late ? 'Venció' : 'Vence' }}</small>{{ formatClock(selected.scheduledEndAt) }}</span>
              </div>
              <p class="tl-state">
                <template v-if="timeline.late">
                  Lleva <b>{{ formatMinutes(timeline.overMinutes) }}</b> fuera del turno.
                </template>
                <template v-else>Le quedan <b>{{ formatMinutes(timeline.leftMinutes) }}</b> de turno.</template>
              </p>
            </div>

            <p v-if="selected.pendingOrders" class="notice notice-warn" role="alert">
              {{ selected.pendingOrders }} {{ selected.pendingOrders === 1 ? 'pedido sigue' : 'pedidos siguen' }} en cocina.
              Deben entregarse o anularse antes de cerrar la salida.
            </p>
          </aside>

          <section class="panel bill">
            <p v-if="previewLoading && !preview" class="muted">Calculando el cobro…</p>
            <p v-else-if="previewError" class="notice notice-error">{{ previewError }}</p>

            <template v-else-if="preview">
              <header class="bill-head">
                <h2>Cobro de la salida</h2>
                <span class="muted">Calculado a las {{ formatClock(new Date().toISOString()) }}</span>
              </header>

              <ChargeBreakdown :charge="preview" :total-label="preview.approximate ? 'Total estimado' : 'Total a cobrar'" />
              <p v-if="preview.approximate" class="muted small">
                Estimado con la tarifa real y los pedidos entregados. El descuento por visitas y el anticipo de una reserva
                los aplica el servidor al cobrar; el comprobante muestra el monto final.
              </p>

              <div class="pay">
                <h3>Pago</h3>
                <PaymentLines
                  v-model="payments"
                  :total="Number(preview.total)"
                  :methods="methods"
                  :allow-split="!CHECKOUT_CONNECTED"
                  :editable-amount="!CHECKOUT_CONNECTED"
                />
              </div>

              <p v-if="submitError" class="notice notice-error" role="alert">{{ submitError }}</p>

              <button type="button" class="btn btn-primary btn-block cta" :disabled="saving" @click="confirm">
                {{ saving ? 'Cerrando salida…' : `Cobrar ${formatQ(Number(preview.total))} y cerrar salida` }}
              </button>
            </template>
          </section>
        </div>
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
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(320px, 420px);
  gap: 24px;
  align-items: start;
}

.done .done-receipt {
  max-width: none;
}

.done-side {
  position: sticky;
  top: 90px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.done-head {
  display: flex;
  align-items: center;
  gap: 14px;
}

.done-head h2 {
  margin: 0;
  font-size: 20px;
}

.done-head p {
  margin: 0;
}

.check {
  display: grid;
  flex: none;
  width: 44px;
  height: 44px;
  place-items: center;
  border-radius: 50%;
  background: color-mix(in srgb, var(--ok) 18%, transparent);
  color: var(--ok);
  font-size: 22px;
  font-weight: 800;
}

.paid {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 16px;
  border-radius: 14px;
  background: var(--surface-2);
}

.paid strong {
  font-size: 34px;
  font-weight: 800;
  letter-spacing: -0.01em;
}

.change {
  color: var(--alert);
  font-weight: 700;
}

.steps {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.steps li {
  position: relative;
  padding-left: 26px;
  color: var(--ink-2);
}

.steps li::before {
  content: '';
  position: absolute;
  top: 5px;
  left: 2px;
  width: 12px;
  height: 12px;
  border: 2px solid var(--line);
  border-radius: 50%;
}

.steps li.ok {
  color: var(--ink);
}

.steps li.ok::before {
  border-color: var(--ok);
  background: var(--ok);
}

.next {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.next h3 {
  margin: 0;
  font-size: 14px;
}

.next-stay {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-left: 4px solid var(--ok);
  border-radius: 10px;
  background: var(--bg);
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}

.next-stay:hover {
  border-color: var(--crimson);
}

.next-stay.soon {
  border-left-color: var(--alert);
}

.next-stay.late {
  border-left-color: var(--danger);
}

.next-stay strong {
  font-size: 18px;
}

.next-stay span {
  color: var(--ink-2);
  font-size: 13px;
}

.done-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.list-tools {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.list-tools .input {
  height: 42px;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.filter {
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  color: var(--ink-2);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.filter b {
  margin-left: 4px;
  color: var(--ink);
}

.filter.active {
  border-color: var(--crimson);
  background: var(--crimson-soft);
  color: var(--ink);
}

.filter.late b {
  color: var(--danger);
}

.filter.soon b {
  color: var(--alert);
}

.stay-scroll {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: calc(100vh - 330px);
  min-height: 240px;
  padding-right: 4px;
  overflow-y: auto;
}

.stay {
  border-left: 4px solid var(--ok) !important;
}

.stay.soon {
  border-left-color: var(--alert) !important;
}

.stay.late {
  border-left-color: var(--danger) !important;
}

.stay.soon .time {
  color: var(--alert);
  font-weight: 700;
}

.stay.late .time {
  color: var(--danger);
  font-weight: 700;
}

.none {
  margin: 0;
}

.detail {
  position: sticky;
  top: 90px;
}


.layout.picking {
  grid-template-columns: 1fr;
}

.layout.picking .detail {
  display: none;
}

.list-tools {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
}

.list-tools .input {
  flex: 1 1 260px;
  max-width: 380px;
}

.stay-scroll {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  max-height: none;
  min-height: 0;
  padding: 0;
  overflow: visible;
}

.layout:not(.picking) {
  grid-template-columns: 1fr;
}

/* con una estancia elegida solo se ve su cobro */
.layout:not(.picking) .list {
  display: none;
}

.layout:not(.picking) .detail {
  position: static;
}

.detail-nav {
  display: flex;
  justify-content: space-between;
}

.detail-grid {
  display: grid;
  grid-template-columns: minmax(280px, 380px) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.stay-card {
  --tone: var(--ok);
  display: flex;
  flex-direction: column;
  gap: 22px;
  border-top: 4px solid var(--tone);
}

.stay-card.soon {
  --tone: var(--alert);
}

.stay-card.late {
  --tone: var(--danger);
}

.stay-hero {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.stay-hero > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.label {
  color: var(--ink-2);
  font-size: 12px;
}

.hero-num {
  font-size: 64px;
  font-weight: 800;
  line-height: 0.95;
  letter-spacing: -0.02em;
}

.hero-side {
  align-items: flex-end;
  padding: 10px 14px;
  border: 1px dashed var(--line);
  border-radius: 12px;
  text-align: right;
}

.hero-side strong {
  font-size: 24px;
}

.facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin: 0;
  padding: 14px 0;
  border-block: 1px solid var(--line);
}

.facts dt {
  color: var(--ink-2);
  font-size: 12px;
}

.facts dd {
  margin: 2px 0 0;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.tl {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tl-track {
  position: relative;
  height: 10px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--surface-2);
}

.tl-shift,
.tl-over {
  position: absolute;
  top: 0;
  bottom: 0;
}

.tl-shift {
  left: 0;
  background: var(--ok);
}

.tl-over {
  right: 0;
  background: repeating-linear-gradient(-45deg, var(--danger) 0 6px, color-mix(in srgb, var(--danger) 70%, transparent) 6px 12px);
}

.tl-marks {
  display: flex;
  justify-content: space-between;
  font-weight: 700;
}

.tl-marks span {
  display: flex;
  flex-direction: column;
}

.tl-marks small {
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 500;
}

.tl-end {
  text-align: right;
}

.tl-state {
  margin: 4px 0 0;
  color: var(--ink-2);
}

.tl-state b {
  color: var(--tone);
}

.bill {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.bill-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 6px;
}

.bill-head h2 {
  margin: 0;
  font-size: 20px;
}

.pay {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-radius: 14px;
  background: var(--surface-2);
}

.pay h3 {
  margin: 0;
}

.cta {
  height: 56px;
  font-size: 17px;
}

.stay {
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}

.card-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.card-top .room {
  min-width: 0;
  font-size: 26px;
  line-height: 1;
}

.card-top .time {
  color: var(--ok);
  font-size: 13px;
  font-weight: 700;
  text-align: right;
}

.stay .tag {
  align-self: flex-start;
}

.head-actions {
  display: flex;
  gap: 14px;
}

@media (max-width: 900px) {
  .layout {
    grid-template-columns: 1fr;
  }

  .stay-scroll {
    max-height: none;
  }

  .detail {
    position: static;
  }

  .detail-grid,
  .done {
    grid-template-columns: 1fr;
  }

  .done-side {
    position: static;
  }

  .hero-num {
    font-size: 48px;
  }
}
</style>
