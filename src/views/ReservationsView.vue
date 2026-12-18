<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppDialog from '@/components/AppDialog.vue'
import AppPagination from '@/components/AppPagination.vue'
import ReservationFormDialog from '@/components/reservations/ReservationFormDialog.vue'
import {
  RESERVATIONS_CONNECTED,
  cancelReservation,
  checkInReservation,
  getReservations,
} from '@/api/reservations'
import { getAllBoardRooms } from '@/api/rooms'
import { getStayShifts } from '@/api/stays'
import { getPaymentMethods } from '@/api/checkout'
import { errorCode } from '@/api/http'
import { formatQ } from '@/utils/money'
import { formatClock, formatMinutes, minutesUntil } from '@/utils/time'

const STATUS = {
  PENDING: { label: 'Pendiente', tag: 'tag-info' },
  FULFILLED: { label: 'Llegó', tag: 'tag-ok' },
  NO_SHOW: { label: 'No llegó', tag: 'tag-danger' },
  CANCELLED: { label: 'Cancelada', tag: '' },
  VOIDED: { label: 'Anulada', tag: '' },
}

const ERRORS = {
  reservation_not_pending: 'Esa reserva ya no está pendiente. La lista se actualizó.',
  reservation_not_cancellable: 'Esa reserva ya no está pendiente. La lista se actualizó.',
  reservation_not_arrivable: 'Esa reserva ya no está pendiente. La lista se actualizó.',
  reservation_expired: 'Pasó la tolerancia de la hora pactada: la reserva ya venció.',
  reservation_arrival_expired: 'Pasó la tolerancia de la hora pactada: la reserva ya venció.',
  cash_register_closed: 'Abre tu caja para devolver el anticipo.',
  room_not_available: 'La habitación no está disponible para registrar la llegada.',
  network_error: 'No hay conexión con el servidor.',
}

const router = useRouter()

const reservations = ref([])
const pageInfo = ref({ page: 0, totalPages: 1, totalElements: 0 })
const page = ref(0)
const status = ref('PENDING')
const loading = ref(true)
const message = ref({ type: '', text: '' })
const now = ref(Date.now())

const rooms = ref([])
const shifts = ref([])
const methods = ref([])
const formOpen = ref(false)

const cancelling = ref(null)
const refundDeposit = ref(false)
const refundMethodId = ref(null)
const working = ref(false)

async function load() {
  loading.value = true
  try {
    const result = await getReservations({ status: status.value, page: page.value, size: 15 })
    reservations.value = result.content
    pageInfo.value = result
  } catch (e) {
    message.value = { type: 'error', text: `No se pudieron cargar las reservas (${errorCode(e)}).` }
  } finally {
    loading.value = false
  }
}

// El contador de vencimiento avanza solo; la lista se vuelve a pedir cada minuto
let ticker = null
onMounted(async () => {
  load()
  ticker = setInterval(() => {
    now.value = Date.now()
    if (new Date().getSeconds() < 10) load()
  }, 10_000)
  try {
    const [shiftList, methodList] = await Promise.all([getStayShifts(), getPaymentMethods()])
    shifts.value = shiftList
    methods.value = methodList
  } catch {
    // sin catálogos solo se deshabilita "Nueva reserva"
  }
})
onBeforeUnmount(() => clearInterval(ticker))

watch(status, () => {
  page.value = 0
  load()
})

function changePage(value) {
  page.value = value
  load()
}

async function openForm() {
  message.value = { type: '', text: '' }
  try {
    rooms.value = (await getAllBoardRooms()).filter((r) => r.status === 'AVAILABLE')
  } catch (e) {
    message.value = { type: 'error', text: `No se pudieron cargar las habitaciones (${errorCode(e)}).` }
    return
  }
  if (!rooms.value.length) {
    message.value = { type: 'error', text: 'No hay habitaciones libres para reservar en este momento.' }
    return
  }
  formOpen.value = true
}

function onSaved(created) {
  formOpen.value = false
  message.value = {
    type: 'ok',
    text: `Reserva creada para la habitación ${created.roomNumber} a las ${formatClock(created.expectedArrivalAt)}. Se cobró el anticipo de ${formatQ(created.depositAmount)}.`,
  }
  status.value === 'PENDING' ? load() : (status.value = 'PENDING')
}

async function arrive(reservation) {
  working.value = true
  try {
    const result = await checkInReservation(reservation.id)
    message.value = {
      type: 'ok',
      text: `Llegada registrada: habitación ${result.roomNumber} ocupada hasta las ${formatClock(result.scheduledEndAt)}. El anticipo se descontará al salir.`,
    }
    load()
  } catch (e) {
    const code = errorCode(e)
    message.value = { type: 'error', text: ERRORS[code] ?? `No se pudo registrar la llegada (${code}).` }
    load()
  } finally {
    working.value = false
  }
}

function startCancel(reservation) {
  cancelling.value = reservation
  refundDeposit.value = false
  refundMethodId.value = methods.value[0]?.id ?? null
}

async function confirmCancel() {
  working.value = true
  try {
    const result = await cancelReservation(
      cancelling.value.id,
      refundDeposit.value ? { refundDeposit: true, paymentMethodId: refundMethodId.value } : null,
    )
    const refunded = Number(result.refundedAmount ?? 0)
    message.value = {
      type: 'ok',
      text: `Reserva de la habitación ${cancelling.value.roomNumber} cancelada; vuelve a Libre. ${
        refunded > 0 ? `Se devolvieron ${formatQ(refunded)} al cliente.` : 'El anticipo quedó retenido.'
      }`,
    }
    cancelling.value = null
    load()
  } catch (e) {
    const code = errorCode(e)
    message.value = { type: 'error', text: ERRORS[code] ?? `No se pudo cancelar (${code}).` }
    cancelling.value = null
    load()
  } finally {
    working.value = false
  }
}

function arrivalNote(reservation) {
  if (reservation.status !== 'PENDING') return ''
  const toArrival = minutesUntil(reservation.expectedArrivalAt, now.value)
  if (toArrival > 0) return `Llega en ${formatMinutes(toArrival)}`
  const toExpire = minutesUntil(reservation.expiresAt, now.value)
  return toExpire > 0 ? `Atrasado, vence en ${formatMinutes(toExpire)}` : 'Venció la tolerancia'
}

function formatDay(iso) {
  return new Date(iso).toLocaleDateString('es-GT', { day: 'numeric', month: 'short' })
}
</script>

<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h1>Reservas</h1>
        <p class="page-sub">Con anticipo del 30 %. Si el cliente no llega 20 minutos después de la hora, se libera.</p>
      </div>
      <button type="button" class="btn btn-primary" :disabled="!shifts.length" @click="openForm">Nueva reserva</button>
    </header>

    <p v-if="!RESERVATIONS_CONNECTED" class="notice notice-warn">
      Vista previa con datos de ejemplo: el backend todavía no publica las reservas.
    </p>

    <nav class="tab-bar" aria-label="Estado de las reservas">
      <button type="button" :class="{ active: status === 'PENDING' }" @click="status = 'PENDING'">Pendientes</button>
      <button type="button" :class="{ active: status === '' }" @click="status = ''">Todas</button>
      <button type="button" :class="{ active: status === 'NO_SHOW' }" @click="status = 'NO_SHOW'">No llegaron</button>
    </nav>

    <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
      {{ message.text }}
    </p>

    <p v-if="loading && !reservations.length" class="empty-state">Cargando reservas…</p>
    <p v-else-if="!reservations.length" class="empty-state">
      {{ status === 'PENDING' ? 'No hay reservas pendientes.' : 'No hay reservas con este filtro.' }}
    </p>

    <div v-else class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Llegada</th>
            <th>Habitación</th>
            <th>Cliente</th>
            <th>Turno</th>
            <th class="num">Estimado</th>
            <th class="num">Anticipo</th>
            <th>Estado</th>
            <th><span class="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in reservations" :key="r.id">
            <td>
              <strong>{{ formatClock(r.expectedArrivalAt) }}</strong>
              <span class="sub">{{ formatDay(r.expectedArrivalAt) }}</span>
              <span v-if="arrivalNote(r)" class="sub" :class="{ late: minutesUntil(r.expectedArrivalAt, now) <= 0 }">
                {{ arrivalNote(r) }}
              </span>
            </td>
            <td>{{ r.roomNumber }} <span class="sub">{{ r.roomType }}</span></td>
            <td class="customer">{{ r.plate ?? r.anonymousCode }}</td>
            <td>{{ r.stayShiftName }}</td>
            <td class="num">{{ formatQ(r.estimatedAmount) }}</td>
            <td class="num">
              {{ formatQ(r.depositAmount) }}
              <span v-if="r.depositRetained" class="sub retained">Retenido</span>
            </td>
            <td>
              <span class="tag" :class="STATUS[r.status]?.tag">{{ STATUS[r.status]?.label ?? r.status }}</span>
            </td>
            <td class="actions">
              <template v-if="r.status === 'PENDING'">
                <button type="button" class="text-btn" :disabled="working" @click="arrive(r)">Registrar llegada</button>
                <button type="button" class="text-btn danger" :disabled="working" @click="startCancel(r)">
                  Cancelar
                </button>
              </template>
              <button
                v-else-if="r.status === 'FULFILLED'"
                type="button"
                class="text-btn"
                @click="router.push({ name: 'entradas-salidas', query: { tab: 'salida' } })"
              >
                Ver en salidas
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppPagination
      :page="pageInfo.page"
      :total-pages="pageInfo.totalPages"
      :total-elements="pageInfo.totalElements"
      label="reservas"
      singular="reserva"
      @change="changePage"
    />

    <ReservationFormDialog
      :open="formOpen"
      :rooms="rooms"
      :shifts="shifts"
      :methods="methods"
      @close="formOpen = false"
      @saved="onSaved"
    />

    <AppDialog
      :open="Boolean(cancelling)"
      :title="cancelling ? `Cancelar la reserva de la ${cancelling.roomNumber}` : ''"
      @close="cancelling = null"
    >
      <form v-if="cancelling" class="cancel" @submit.prevent="confirmCancel">
        <p class="muted">
          La habitación vuelve a Libre. El anticipo de {{ formatQ(cancelling.depositAmount) }} se retiene, salvo que
          decidas devolverlo; la devolución queda como un movimiento aparte en tu caja.
        </p>
        <label class="check">
          <input v-model="refundDeposit" type="checkbox" />
          Devolver el anticipo al cliente
        </label>
        <div v-if="refundDeposit" class="field">
          <label for="refund-method">Devolver en</label>
          <select id="refund-method" v-model="refundMethodId" class="input">
            <option v-for="m in methods" :key="m.id" :value="m.id">{{ m.name }}</option>
          </select>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" @click="cancelling = null">Volver</button>
          <button type="submit" class="btn btn-primary" :disabled="working">Cancelar reserva</button>
        </div>
      </form>
    </AppDialog>
  </section>
</template>

<style scoped>
.table td {
  white-space: nowrap;
}

.sub {
  display: block;
  color: var(--ink-2);
  font-size: 12px;
}

.sub.late {
  color: var(--alert);
  font-weight: 700;
}

.retained {
  color: var(--danger);
  font-weight: 700;
}

.customer {
  letter-spacing: 0.03em;
}

.actions {
  text-align: right;
}

.actions .text-btn + .text-btn {
  margin-left: 14px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}

.cancel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cancel p {
  margin: 0;
}

.check {
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 600;
}

.check input {
  width: 18px;
  height: 18px;
  accent-color: var(--crimson);
}
</style>
