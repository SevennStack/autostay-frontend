<script setup>
import { computed, onMounted, ref } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import AppPagination from '@/components/AppPagination.vue'
import ReceiptCard from '@/components/billing/ReceiptCard.vue'
import { CHARGES_CONNECTED, getCharge, getCharges, voidPayment } from '@/api/charges'
import { errorCode } from '@/api/http'
import { formatQ } from '@/utils/money'
import { ROLES } from '@/config/roles'
import { useAuthStore } from '@/stores/auth'

const ERRORS = {
  cash_register_not_open: 'La caja de ese pago ya está cerrada. Gerencia debe reabrirla para poder anularlo.',
  payment_already_voided: 'Ese pago ya estaba anulado.',
  forbidden: 'Solo quien cobró en esa caja o gerencia puede anular el pago.',
  network_error: 'No hay conexión con el servidor.',
}

const auth = useAuthStore()
const isManager = computed(() => auth.role === ROLES.MANAGER)

const charges = ref([])
const pageInfo = ref({ page: 0, totalPages: 1, totalElements: 0 })
const page = ref(0)
const loading = ref(true)
const message = ref({ type: '', text: '' })

const receipt = ref(null) // comprobante abierto
const voiding = ref(null) // pago que se va a anular
const working = ref(false)
const dialogError = ref('')

async function load() {
  loading.value = true
  try {
    const result = await getCharges({ page: page.value, size: 15 })
    charges.value = result.content
    pageInfo.value = result
  } catch (e) {
    message.value = { type: 'error', text: `No se pudieron cargar los cobros (${errorCode(e)}).` }
  } finally {
    loading.value = false
  }
}

onMounted(load)

function changePage(value) {
  page.value = value
  load()
}

async function openReceipt(charge) {
  dialogError.value = ''
  voiding.value = null
  try {
    receipt.value = await getCharge(charge.chargeId)
  } catch (e) {
    message.value = { type: 'error', text: `No se pudo abrir el comprobante (${errorCode(e)}).` }
  }
}

async function confirmVoid() {
  working.value = true
  dialogError.value = ''
  try {
    const result = await voidPayment(voiding.value.paymentId)
    message.value = {
      type: 'ok',
      text: `Pago de ${formatQ(voiding.value.amount)} anulado en el comprobante ${receipt.value.receiptNumber}. Saldo pendiente: ${formatQ(result.balanceDue)}.`,
    }
    receipt.value = null
    voiding.value = null
    load()
  } catch (e) {
    const code = errorCode(e)
    dialogError.value = ERRORS[code] ?? `No se pudo anular el pago (${code}).`
  } finally {
    working.value = false
  }
}

function printReceipt() {
  window.print()
}

// Totales de los cobros que se ven en la lista
const kpis = computed(() => {
  const total = charges.value.reduce((sum, c) => sum + Number(c.total || 0), 0)
  const due = charges.value.reduce((sum, c) => sum + Number(c.balanceDue || 0), 0)
  const voided = charges.value.reduce((n, c) => n + (c.payments ?? []).filter((p) => p.voided).length, 0)
  return { total, due, voided, count: charges.value.length, ticket: charges.value.length ? total / charges.value.length : 0 }
})

// Filas con un encabezado por día y el total cobrado ese día
const rows = computed(() => {
  const out = []
  let current = null
  for (const charge of charges.value) {
    const day = new Date(charge.chargedAt).toLocaleDateString('es-GT', { weekday: 'long', day: 'numeric', month: 'long' })
    if (!current || current.day !== day) {
      current = { day, key: `d-${day}`, total: 0, count: 0 }
      out.push(current)
    }
    current.total += Number(charge.total || 0)
    current.count += 1
    out.push({ charge, key: charge.chargeId })
  }
  return out
})

const METHOD_CLASS = { Efectivo: 'cash', Tarjeta: 'card', Transferencia: 'transfer' }

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit', hour12: false })
}

function formatDate(iso) {
  return new Date(iso).toLocaleString('es-GT', { dateStyle: 'short', timeStyle: 'short', hour12: false })
}
</script>

<template>
  <section class="page">
    <div class="page no-print">
      <header class="page-head">
        <div>
          <h1>Cobros</h1>
          <p class="page-sub">
            {{ isManager ? 'Cobros de la sucursal.' : 'Cobros de tu caja.' }} Los pagos no se borran: se anulan y queda en
            la bitácora.
          </p>
        </div>
        <button type="button" class="btn btn-secondary" :disabled="loading" @click="load">Actualizar</button>
      </header>

      <p v-if="!CHARGES_CONNECTED" class="notice notice-warn">
        Vista previa con datos de ejemplo: el backend ya anula pagos, pero todavía no publica el listado de cobros.
      </p>

      <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
        {{ message.text }}
      </p>

      <div v-if="charges.length" class="kpis">
        <div class="kpi main">
          <span>Cobrado en la lista</span>
          <strong>{{ formatQ(kpis.total) }}</strong>
          <small>{{ kpis.count }} {{ kpis.count === 1 ? 'cobro' : 'cobros' }}</small>
        </div>
        <div class="kpi">
          <span>Ticket promedio</span>
          <strong>{{ formatQ(kpis.ticket) }}</strong>
        </div>
        <div class="kpi" :class="{ warn: kpis.due > 0 }">
          <span>Saldo pendiente</span>
          <strong>{{ formatQ(kpis.due) }}</strong>
        </div>
        <div class="kpi" :class="{ warn: kpis.voided }">
          <span>Pagos anulados</span>
          <strong>{{ kpis.voided }}</strong>
        </div>
      </div>

      <p v-if="loading && !charges.length" class="empty-state">Cargando cobros…</p>
      <p v-else-if="!charges.length" class="empty-state">Todavía no hay cobros.</p>

      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Hora</th>
              <th>Habitación</th>
              <th>Comprobante</th>
              <th>Pagos</th>
              <th class="num">Total</th>
              <th class="num">Saldo</th>
              <th><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            <template v-for="row in rows" :key="row.key">
            <tr v-if="row.day" class="day-row">
              <td colspan="4">{{ row.day }}</td>
              <td class="num">{{ formatQ(row.total) }}</td>
              <td colspan="2" class="day-count">{{ row.count }} {{ row.count === 1 ? 'cobro' : 'cobros' }}</td>
            </tr>
            <tr v-else>
              <td class="time">{{ formatTime(row.charge.chargedAt) }}</td>
              <td>
                <strong class="room">{{ row.charge.roomNumber }}</strong>
                <span class="sub">{{ row.charge.roomType }}</span>
              </td>
              <td class="receipt-number">{{ row.charge.receiptNumber }}</td>
              <td>
                <span
                  v-for="p in row.charge.payments"
                  :key="p.paymentId"
                  class="pay"
                  :class="[METHOD_CLASS[p.method], { voided: p.voided }]"
                >
                  {{ p.method }} {{ formatQ(p.amount) }}
                </span>
              </td>
              <td class="num">{{ formatQ(row.charge.total) }}</td>
              <td class="num" :class="{ due: row.charge.balanceDue > 0 }">{{ formatQ(row.charge.balanceDue) }}</td>
              <td class="actions">
                <button type="button" class="text-btn" @click="openReceipt(row.charge)">Ver comprobante</button>
              </td>
            </tr>
            </template>
          </tbody>
        </table>
      </div>

      <AppPagination
        :page="pageInfo.page"
        :total-pages="pageInfo.totalPages"
        :total-elements="pageInfo.totalElements"
        label="cobros"
        singular="cobro"
        @change="changePage"
      />
    </div>

    <AppDialog :open="Boolean(receipt)" :title="receipt ? `Comprobante ${receipt.receiptNumber}` : ''" wide @close="receipt = null">
      <div v-if="receipt" class="receipt-dialog">
        <ReceiptCard :receipt="receipt" />

        <section class="payments no-print">
          <h3>Anular un pago</h3>
          <ul>
            <li v-for="p in receipt.payments" :key="p.paymentId" :class="{ voided: p.voided }">
              <span>
                {{ p.method }} {{ formatQ(p.amount) }}
                <small v-if="p.voided">Anulado</small>
              </span>
              <button
                v-if="!p.voided && voiding?.paymentId !== p.paymentId"
                type="button"
                class="text-btn danger"
                @click="voiding = p"
              >
                Anular
              </button>
            </li>
          </ul>

          <div v-if="voiding" class="confirm">
            <p>
              ¿Anular el pago de <strong>{{ formatQ(voiding.amount) }}</strong> en {{ voiding.method.toLowerCase() }}? Deja de
              contar para el saldo y para el efectivo esperado de la caja. No se borra.
            </p>
            <div class="form-actions">
              <button type="button" class="btn btn-secondary" @click="voiding = null">No anular</button>
              <button type="button" class="btn btn-primary" :disabled="working" @click="confirmVoid">
                {{ working ? 'Anulando…' : 'Anular pago' }}
              </button>
            </div>
          </div>

          <p v-if="dialogError" class="notice notice-error" role="alert">{{ dialogError }}</p>
        </section>

        <div class="form-actions no-print">
          <button type="button" class="btn btn-secondary" @click="receipt = null">Cerrar</button>
          <button type="button" class="btn btn-primary" @click="printReceipt">Imprimir</button>
        </div>
      </div>
    </AppDialog>
  </section>
</template>

<style scoped>
.page-head .btn {
  height: 44px;
}

.table td {
  white-space: nowrap;
}

.receipt-number {
  font-weight: 700;
  letter-spacing: 0.02em;
}

.sub {
  display: block;
  color: var(--ink-2);
  font-size: 12px;
}

.pay {
  display: block;
  font-size: 13px;
}

.pay.voided,
.payments li.voided span {
  color: var(--ink-2);
  text-decoration: line-through;
}

.due {
  color: var(--alert);
  font-weight: 700;
}

.actions {
  text-align: right;
}

.receipt-dialog {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.receipt-dialog :deep(.receipt) {
  max-width: none;
  padding: 0;
  border: none;
}

.payments h3 {
  margin-bottom: 8px;
  font-size: 16px;
}

.payments ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.payments li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 0;
  border-top: 1px solid var(--line);
}

.payments small {
  margin-left: 8px;
  color: var(--danger);
  font-weight: 700;
  text-decoration: none;
}

.confirm {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 12px;
  padding: 14px;
  border: 1px solid var(--danger);
  border-radius: 12px;
  background: var(--danger-soft);
}

.confirm p {
  margin: 0;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
.kpis {
  display: grid;
  grid-template-columns: 1.4fr repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.kpi {
  --tone: var(--ink);
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 16px 18px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
}

.kpi span {
  color: var(--ink-2);
  font-size: 13px;
}

.kpi strong {
  color: var(--tone);
  font-size: 26px;
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.kpi small {
  color: var(--ink-2);
  font-size: 12px;
}

.kpi.main {
  border-color: color-mix(in srgb, var(--crimson) 50%, var(--line));
  background: linear-gradient(150deg, var(--crimson-soft), var(--surface) 70%);
}

.kpi.main strong {
  font-size: 32px;
}

.kpi.warn {
  --tone: var(--alert);
}

.day-row td {
  padding-top: 18px !important;
  padding-bottom: 8px !important;
  background: var(--surface-2);
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 700;
  text-transform: capitalize;
}

.day-row .num {
  color: var(--ink);
}

.day-count {
  text-transform: none;
}

.time {
  font-variant-numeric: tabular-nums;
}

.room {
  margin-right: 6px;
  font-size: 16px;
}

.receipt-number {
  color: var(--ink-2) !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  letter-spacing: 0.03em;
}

.pay {
  display: inline-block;
  margin: 2px 6px 2px 0;
  padding: 3px 10px;
  border-left: 3px solid var(--line);
  border-radius: 6px;
  background: var(--surface-2);
  font-size: 13px;
}

.pay.cash {
  border-left-color: var(--ok);
}

.pay.card {
  border-left-color: var(--info, #6b8cff);
}

.pay.transfer {
  border-left-color: var(--alert);
}

@media (max-width: 900px) {
  .kpis {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
