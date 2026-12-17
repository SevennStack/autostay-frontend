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

      <p v-if="loading && !charges.length" class="empty-state">Cargando cobros…</p>
      <p v-else-if="!charges.length" class="empty-state">Todavía no hay cobros.</p>

      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Comprobante</th>
              <th>Fecha</th>
              <th>Habitación</th>
              <th>Pagos</th>
              <th class="num">Total</th>
              <th class="num">Saldo</th>
              <th><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in charges" :key="c.chargeId">
              <td class="receipt-number">{{ c.receiptNumber }}</td>
              <td>{{ formatDate(c.chargedAt) }}</td>
              <td>{{ c.roomNumber }} <span class="sub">{{ c.roomType }}</span></td>
              <td>
                <span v-for="p in c.payments" :key="p.paymentId" class="pay" :class="{ voided: p.voided }">
                  {{ p.method }} {{ formatQ(p.amount) }}
                </span>
              </td>
              <td class="num">{{ formatQ(c.total) }}</td>
              <td class="num" :class="{ due: c.balanceDue > 0 }">{{ formatQ(c.balanceDue) }}</td>
              <td class="actions">
                <button type="button" class="text-btn" @click="openReceipt(c)">Ver comprobante</button>
              </td>
            </tr>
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
</style>
