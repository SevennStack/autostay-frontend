<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getAllBoardRooms } from '@/api/rooms'
import { getRoomTypes } from '@/api/catalogs'
import { checkIn, getStayShifts } from '@/api/stays'
import { quoteStay } from '@/api/pricing'
import { errorCode } from '@/api/http'
import { expectedCheckOut, formatClock, toLocalIso } from '@/utils/time'
import { formatQ } from '@/utils/money'
import { CODE_HINT, CODE_PATTERN, PLATE_HINT, PLATE_PATTERN, generateCustomerCode } from '@/utils/customer'

const ERRORS = {
  room_not_available: 'Esa habitación ya no está libre: otra recepcionista la ocupó o pasó a limpieza. Elige otra; la lista ya se actualizó.',
  concurrent_update: 'Otra recepcionista acaba de asignar esa habitación al mismo tiempo. Elige otra; la lista ya se actualizó.',
  customer_identifier_conflict: 'La placa y el código pertenecen a clientes distintos. Usa solo uno de los dos.',
  customer_identifier_required: 'Ingresa la placa o el código del cliente.',
  invalid_license_plate: 'La placa no tiene un formato válido.',
  invalid_anonymous_code: 'El código admite como máximo 12 caracteres.',
  outside_stay_shift_schedule: 'El turno noche solo se vende de 22:00 a 06:00.',
  pricing_configuration_not_found: 'No hay tarifa configurada para ese tipo y turno.',
  forbidden: 'Solo recepción puede registrar entradas de su sucursal.',
  invalid_request: 'Revisa los datos de la entrada.',
  network_error: 'No hay conexión con el servidor.',
}
const QUOTE_ERRORS = {
  outside_stay_shift_schedule: 'El turno noche solo se vende de 22:00 a 06:00.',
  pricing_configuration_not_found: 'No hay tarifa configurada para ese tipo y turno.',
  room_type_not_found: 'El tipo de habitación ya no existe.',
}

const route = useRoute()
const router = useRouter()

const rooms = ref([])
const roomTypes = ref([])
const shifts = ref([])
const loading = ref(true)
const loadError = ref('')

const form = reactive({ roomId: null, idMode: 'plate', plate: '', code: '', shiftId: null })
const plateError = ref('')
const submitError = ref('')
const saving = ref(false)
const created = ref(null) // entrada registrada

const quote = ref(null)
const quoteError = ref('')
const quoting = ref(false)
const startedAt = ref(new Date())

const availableRooms = computed(() => rooms.value.filter((room) => room.status === 'AVAILABLE'))
const STATUS_LABEL = {
  AVAILABLE: 'Libre',
  OCCUPIED: 'Ocupada',
  CLEANING: 'En limpieza',
  MAINTENANCE: 'Mantenimiento',
  RESERVED: 'Reservada',
}
// Toda la sucursal agrupada por tipo: solo las libres se pueden elegir, el resto da contexto
const roomsByType = computed(() => {
  const groups = new Map()
  const sorted = [...rooms.value].sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }))
  for (const room of sorted) {
    if (!groups.has(room.roomType)) groups.set(room.roomType, [])
    groups.get(room.roomType).push(room)
  }
  return [...groups.entries()]
})
const selectedRoom = computed(() => rooms.value.find((room) => room.id === form.roomId))
const selectedShift = computed(() => shifts.value.find((shift) => shift.id === form.shiftId))
const roomTypeId = computed(() => roomTypes.value.find((t) => t.name === selectedRoom.value?.roomType)?.id)
const checkOut = computed(() =>
  selectedShift.value ? expectedCheckOut(selectedShift.value, startedAt.value) : null,
)

async function loadRooms() {
  rooms.value = await getAllBoardRooms()
}

onMounted(async () => {
  try {
    const [, types, shiftList] = await Promise.all([loadRooms(), getRoomTypes(), getStayShifts()])
    roomTypes.value = types
    shifts.value = shiftList
    form.shiftId = shiftList[0]?.id ?? null
    // si viene del tablero, la habitación ya llega elegida
    const fromBoard = Number(route.query.habitacion)
    form.roomId = availableRooms.value.some((r) => r.id === fromBoard) ? fromBoard : availableRooms.value[0]?.id ?? null
  } catch (error) {
    loadError.value = `No se pudo preparar la entrada (${errorCode(error)}).`
  } finally {
    loading.value = false
  }
})

// El precio siempre lo calcula el backend; aquí solo se pide la vista previa
let quoteRequest = 0
async function refreshQuote() {
  quote.value = null
  quoteError.value = ''
  if (!roomTypeId.value || !selectedShift.value) return
  startedAt.value = new Date()
  const request = ++quoteRequest
  quoting.value = true
  try {
    const result = await quoteStay({
      roomTypeId: roomTypeId.value,
      stayShiftId: selectedShift.value.id,
      checkIn: toLocalIso(startedAt.value),
      checkOut: toLocalIso(checkOut.value),
    })
    if (request === quoteRequest) quote.value = result
  } catch (error) {
    const code = errorCode(error)
    if (request === quoteRequest) quoteError.value = QUOTE_ERRORS[code] ?? `No se pudo calcular el precio (${code}).`
  } finally {
    if (request === quoteRequest) quoting.value = false
  }
}

watch([roomTypeId, () => form.shiftId], refreshQuote)

watch(
  () => [form.plate, form.code],
  ([plate, code]) => {
    if (plate !== plate.toUpperCase()) form.plate = plate.toUpperCase()
    if (code !== code.toUpperCase()) form.code = code.toUpperCase()
  },
)

function generateCode() {
  form.code = generateCustomerCode()
}

function validate() {
  if (form.idMode === 'plate') {
    plateError.value = PLATE_PATTERN.test(form.plate.trim()) ? '' : PLATE_HINT
  } else {
    plateError.value = CODE_PATTERN.test(form.code.trim()) ? '' : CODE_HINT
  }
  return !plateError.value && form.roomId && form.shiftId
}

async function submit() {
  submitError.value = ''
  if (!validate()) return
  saving.value = true
  try {
    const result = await checkIn({
      roomId: form.roomId,
      stayShiftId: form.shiftId,
      licensePlate: form.idMode === 'plate' ? form.plate.trim() : null,
      anonymousCode: form.idMode === 'anonymous' ? form.code.trim() : null,
    })
    // se guarda una foto de lo elegido: la lista de libres se recarga y la selección cambia
    created.value = {
      ...result,
      anonymousCode: form.idMode === 'anonymous' ? form.code.trim() : null,
      plate: form.idMode === 'plate' ? form.plate.trim() : null,
      roomNumber: selectedRoom.value?.number,
      roomType: selectedRoom.value?.roomType,
      garageNumber: selectedRoom.value?.garageNumber,
      shiftName: selectedShift.value?.name,
      shiftPrice: quote.value?.appliedShiftPrice ?? null,
    }
    loadRooms()
  } catch (error) {
    const code = errorCode(error)
    submitError.value = ERRORS[code] ?? `No se pudo registrar la entrada (${code}).`
    if (code === 'room_not_available' || code === 'concurrent_update') {
      await loadRooms()
      form.roomId = availableRooms.value[0]?.id ?? null
    }
  } finally {
    saving.value = false
  }
}

const copied = ref(false)

async function copyCode() {
  try {
    await navigator.clipboard.writeText(created.value.anonymousCode)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    // sin permiso de portapapeles: el código igual se ve en grande
  }
}

function printTicket() {
  window.print()
}

function startWith(roomId) {
  newEntry()
  form.roomId = roomId
}

function newEntry() {
  created.value = null
  copied.value = false
  form.plate = ''
  form.code = ''
  loadRooms().then(() => {
    form.roomId = availableRooms.value[0]?.id ?? null
  })
}
</script>

<template>
  <div class="checkin">
    <p v-if="loading" class="empty">Preparando la entrada…</p>
    <p v-else-if="loadError" class="notice notice-error">{{ loadError }}</p>

    <!-- Entrada registrada -->
    <div v-else-if="created" class="done-layout">
      <section class="panel ticket print-area" aria-live="polite">
        <header class="ticket-head">
          <span class="check" aria-hidden="true">✓</span>
          <div>
            <h2>Entrada registrada</h2>
            <p class="muted">Estancia {{ created.stayId }}, {{ formatClock(created.checkInAt) }}</p>
          </div>
        </header>

        <div class="ticket-room">
          <div>
            <span class="label">Habitación</span>
            <strong class="big">{{ created.roomNumber }}</strong>
            <span class="muted">{{ created.roomType }}</span>
          </div>
          <div class="garage">
            <span class="label">El cliente entra por el garaje</span>
            <strong class="big">{{ created.garageNumber }}</strong>
          </div>
        </div>

        <div class="timeline">
          <div class="times">
            <span><small>Entrada</small>{{ formatClock(created.checkInAt) }}</span>
            <span class="shift">Turno de {{ created.shiftName?.toLowerCase() }}</span>
            <span class="end"><small>Vence</small>{{ formatClock(created.scheduledEndAt) }}</span>
          </div>
          <div class="track" aria-hidden="true"><span></span></div>
          <p class="muted small">Al vencer hay unos minutos de tolerancia; después se cobra tiempo extra por fracciones.</p>
        </div>

        <div class="client">
          <template v-if="created.anonymousCode">
            <span class="label">Código del cliente</span>
            <strong class="code-big">{{ created.anonymousCode }}</strong>
            <span class="muted small">Que lo guarde: con él suma visitas para el descuento de cliente frecuente.</span>
          </template>
          <template v-else>
            <span class="label">Placa</span>
            <strong class="code-big">{{ created.plate }}</strong>
          </template>
        </div>

        <p v-if="created.shiftPrice" class="price">
          <span>Turno</span>
          <strong>{{ formatQ(created.shiftPrice) }}</strong>
          <small>se cobra al salir{{ Number(created.surchargePercentage) > 0 ? `, incluye recargo del ${Number(created.surchargePercentage)} %` : '' }}</small>
        </p>

        <div class="ticket-actions no-print">
          <button v-if="created.anonymousCode" type="button" class="btn btn-secondary" @click="copyCode">
            {{ copied ? 'Código copiado' : 'Copiar código' }}
          </button>
          <button type="button" class="btn btn-secondary" @click="printTicket">Imprimir ficha</button>
        </div>
      </section>

      <aside class="next no-print">
        <section class="panel">
          <h3>Lo siguiente</h3>
          <button type="button" class="btn btn-primary btn-block" @click="newEntry">Registrar otra entrada</button>
          <button type="button" class="btn btn-secondary btn-block" @click="router.push({ name: 'pedidos', query: { estancia: created.stayId } })">
            Cargar un pedido a la {{ created.roomNumber }}
          </button>
          <button type="button" class="btn btn-secondary btn-block" @click="router.push({ name: 'habitaciones' })">
            Ver en el tablero
          </button>
        </section>

        <section class="panel">
          <h3>Libres ahora <span class="count">{{ availableRooms.length }}</span></h3>
          <p v-if="!availableRooms.length" class="muted small">No quedan habitaciones libres.</p>
          <div v-else class="free">
            <button v-for="room in availableRooms" :key="room.id" type="button" class="free-room" @click="startWith(room.id)">
              <strong>{{ room.number }}</strong>
              <small>{{ room.roomType }}</small>
            </button>
          </div>
          <p v-if="availableRooms.length" class="muted small">Toca una para registrar la siguiente entrada.</p>
        </section>
      </aside>
    </div>

    <p v-else-if="!availableRooms.length" class="empty">
      No hay habitaciones libres en este momento. Revisa el tablero para ver cuándo se liberan.
    </p>

    <form v-else class="layout" novalidate @submit.prevent="submit">
      <section class="panel form">
        <fieldset class="field">
          <legend>Habitación <span class="count">{{ availableRooms.length }} libres de {{ rooms.length }}</span></legend>
          <p class="legend-row">
            <span v-for="(label, key) in STATUS_LABEL" :key="key" :class="['st', key]">{{ label }}</span>
          </p>
          <div v-for="[type, list] in roomsByType" :key="type" class="room-group">
            <span class="group-name">{{ type }}</span>
            <div class="room-grid">
              <label
                v-for="room in list"
                :key="room.id"
                class="room-pick"
                :class="[room.status, { active: form.roomId === room.id }]"
                :title="room.status === 'AVAILABLE' ? '' : STATUS_LABEL[room.status] ?? room.status"
              >
                <input v-model="form.roomId" type="radio" :value="room.id" :disabled="room.status !== 'AVAILABLE'" />
                <strong>{{ room.number }}</strong>
                <small>{{ room.status === 'AVAILABLE' ? `Garaje ${room.garageNumber}` : STATUS_LABEL[room.status] ?? room.status }}</small>
              </label>
            </div>
          </div>
        </fieldset>

        <div class="form-cols">
        <div class="col">
        <fieldset class="field">
          <legend>Identificación del cliente</legend>
          <div class="segmented">
            <label :class="{ active: form.idMode === 'plate' }">
              <input v-model="form.idMode" type="radio" value="plate" />
              Placa del vehículo
            </label>
            <label :class="{ active: form.idMode === 'anonymous' }">
              <input v-model="form.idMode" type="radio" value="anonymous" />
              Código anónimo
            </label>
          </div>
        </fieldset>

        <div v-if="form.idMode === 'plate'" class="field">
          <label for="checkin-plate">Placa</label>
          <input
            id="checkin-plate"
            v-model.trim="form.plate"
            class="input plate"
            maxlength="10"
            autocomplete="off"
            spellcheck="false"
            placeholder="P-123ABC"
            :aria-invalid="Boolean(plateError)"
          />
          <span v-if="plateError" class="field-error">{{ plateError }}</span>
        </div>
        <div v-else class="field">
          <label for="checkin-code">Código del cliente</label>
          <div class="code-row">
            <input
              id="checkin-code"
              v-model.trim="form.code"
              class="input plate"
              maxlength="12"
              autocomplete="off"
              spellcheck="false"
              placeholder="AB12-CD34"
              :aria-invalid="Boolean(plateError)"
            />
            <button type="button" class="btn btn-secondary" @click="generateCode">Generar</button>
          </div>
          <span v-if="plateError" class="field-error">{{ plateError }}</span>
          <span v-else class="hint">Si el cliente ya tiene código, escríbelo para que cuenten sus visitas.</span>
        </div>

        </div>
        <fieldset class="field col">
          <legend>Turno</legend>
          <div class="segmented">
            <label v-for="shift in shifts" :key="shift.id" :class="{ active: form.shiftId === shift.id }">
              <input v-model="form.shiftId" type="radio" :value="shift.id" />
              {{ shift.name }}
              <small v-if="shift.startTime">{{ shift.startTime.slice(0, 5) }}–{{ shift.endTime.slice(0, 5) }}</small>
            </label>
          </div>
        </fieldset>
        </div>
      </section>

      <aside class="panel summary">
        <h2>Resumen</h2>
        <dl>
          <div>
            <dt>Habitación</dt>
            <dd>{{ selectedRoom ? `${selectedRoom.number}, ${selectedRoom.roomType}` : '—' }}</dd>
          </div>
          <div>
            <dt>Entrada</dt>
            <dd>{{ formatClock(startedAt.toISOString()) }}</dd>
          </div>
          <div>
            <dt>Salida prevista</dt>
            <dd>{{ checkOut ? formatClock(checkOut.toISOString()) : '—' }}</dd>
          </div>
        </dl>

        <div class="price">
          <p v-if="quoting" class="muted">Calculando precio…</p>
          <p v-else-if="quoteError" class="field-error">{{ quoteError }}</p>
          <template v-else-if="quote">
            <p class="total">
              <span>Total del turno</span>
              <strong>{{ formatQ(quote.appliedShiftPrice) }}</strong>
            </p>
            <p v-if="quote.surchargeApplied" class="muted">Incluye el recargo del día.</p>
            <p class="muted">Hora extra: {{ formatQ(quote.appliedOvertimeHourlyRate) }} por hora, tras la tolerancia.</p>
          </template>
          <p class="muted small">El cobro se hace al salir.</p>
        </div>

        <p v-if="submitError" class="notice notice-error" role="alert">{{ submitError }}</p>

        <button type="submit" class="btn btn-primary btn-block" :disabled="saving || Boolean(quoteError)">
          {{ saving ? 'Registrando…' : 'Registrar entrada' }}
        </button>
      </aside>
    </form>
  </div>
</template>

<style scoped>
.checkin {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.layout {
  display: grid;
  grid-template-columns: 1fr 340px;
  gap: 20px;
  align-items: start;
}

.form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

fieldset {
  margin: 0;
  padding: 0;
  border: none;
}

legend {
  margin-bottom: 7px;
  font-size: 14px;
  font-weight: 600;
}

.segmented {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.segmented label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 46px;
  padding: 0 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--bg);
  color: var(--ink-2);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.segmented label.active {
  border-color: var(--crimson);
  background: var(--crimson-soft);
  color: var(--ink);
}

.segmented label:focus-within {
  box-shadow: 0 0 0 4px var(--crimson-ring);
}

.segmented input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.segmented small {
  color: var(--ink-2);
  font-weight: 500;
}

.plate {
  max-width: 240px;
  font-size: 18px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.hint {
  margin: -8px 0 0;
  color: var(--ink-2);
  font-size: 14px;
}

.summary {
  position: sticky;
  top: 88px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.summary h2 {
  font-size: 18px;
}

dl {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
}

dl div {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}

dt {
  color: var(--ink-2);
}

dd {
  margin: 0;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.price {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}

.price p {
  margin: 0;
}

.total {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 12px;
}

legend .count {
  margin-left: 6px;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--surface-2);
  color: var(--ink-2);
  font-size: 12px;
}

.room-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.room-group + .room-group {
  margin-top: 10px;
}

.group-name {
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 600;
}

.room-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
  gap: 8px;
}

.room-pick {
  display: flex;
  flex-direction: column;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-left: 3px solid var(--estado-libre);
  border-radius: 10px;
  background: var(--bg);
  cursor: pointer;
}

.room-pick strong {
  font-size: 20px;
  line-height: 1.1;
}

.room-pick small {
  color: var(--ink-2);
  font-size: 12px;
}

.room-pick.active {
  border-color: var(--crimson);
  background: var(--crimson-soft);
}

.room-pick:focus-within {
  box-shadow: 0 0 0 4px var(--crimson-ring);
}

.room-pick input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.total strong {
  font-size: 26px;
  font-variant-numeric: tabular-nums;
}

.muted {
  color: var(--ink-2);
  font-size: 14px;
}

.small {
  font-size: 13px;
}

.done {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 620px;
}

.done h2 {
  font-size: 22px;
}

.done p {
  margin: 0;
}

.code-row {
  display: flex;
  gap: 8px;
}

.code-row .btn {
  height: 48px;
}

.code {
  font-size: 18px;
  letter-spacing: 0.06em;
}

.ok {
  color: var(--ok);
}

.done-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 6px;
}

.empty {
  margin: 0;
  padding: 28px;
  border: 1px dashed var(--line);
  border-radius: 16px;
  color: var(--ink-2);
}

.done-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 20px;
  align-items: start;
}

.ticket {
  display: flex;
  flex-direction: column;
  gap: 22px;
  border-top: 4px solid var(--ok);
}

.ticket-head {
  display: flex;
  align-items: center;
  gap: 14px;
}

.ticket-head h2 {
  font-size: 22px;
}

.ticket-head p,
.ticket p {
  margin: 0;
}

.check {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(79, 209, 139, 0.15);
  color: var(--ok);
  font-size: 22px;
  font-weight: 800;
}

.ticket-room {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  padding: 18px;
  border-radius: 14px;
  background: var(--bg);
}

.ticket-room > div {
  display: flex;
  flex-direction: column;
}

.garage {
  padding-left: 16px;
  border-left: 1px solid var(--line);
}

.label {
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 600;
}

.big {
  font-size: 52px;
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: -0.02em;
}

.timeline .times {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
  font-size: 22px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.timeline small {
  display: block;
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 600;
}

.timeline .end {
  text-align: right;
}

.timeline .shift {
  color: var(--ink-2);
  font-size: 14px;
  font-weight: 600;
}

.track {
  height: 8px;
  margin: 10px 0 8px;
  border-radius: 999px;
  background: var(--surface-2);
}

.track span {
  display: block;
  width: 3%;
  height: 100%;
  border-radius: inherit;
  background: var(--passion);
}

.client {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.code-big {
  font-size: 32px;
  letter-spacing: 0.08em;
}

.price {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}

.price strong {
  font-size: 24px;
}

.price small {
  color: var(--ink-2);
}

.ticket-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.next {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.next .panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px;
}

.next h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 17px;
}

.next .count {
  padding: 0 9px;
  border-radius: 999px;
  background: var(--surface-2);
  color: var(--ink-2);
  font-size: 13px;
}

.free {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(78px, 1fr));
  gap: 8px;
}

.free-room {
  display: flex;
  flex-direction: column;
  padding: 10px;
  border: 1px solid var(--line);
  border-left: 3px solid var(--estado-libre);
  border-radius: 10px;
  background: var(--bg);
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.free-room:hover,
.free-room:focus-visible {
  border-color: var(--estado-libre);
  outline: none;
}

.free-room strong {
  font-size: 18px;
}

.free-room small {
  color: var(--ink-2);
  font-size: 12px;
}

.legend-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin: 0 0 4px;
  color: var(--ink-2);
  font-size: 12px;
}

.st::before {
  content: '';
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 6px;
  border-radius: 50%;
  background: var(--estado-libre);
}

.st.OCCUPIED::before {
  background: var(--estado-ocupada);
}

.st.CLEANING::before {
  background: var(--estado-limpieza);
}

.st.MAINTENANCE::before {
  background: var(--estado-mantenimiento);
}

.st.RESERVED::before {
  background: var(--estado-reservada);
}

.room-pick.OCCUPIED {
  border-left-color: var(--estado-ocupada);
}

.room-pick.CLEANING {
  border-left-color: var(--estado-limpieza);
}

.room-pick.MAINTENANCE {
  border-left-color: var(--estado-mantenimiento);
}

.room-pick.RESERVED {
  border-left-color: var(--estado-reservada);
}

.room-pick:not(.AVAILABLE) {
  opacity: 0.45;
  cursor: not-allowed;
}

.room-pick.AVAILABLE:hover {
  border-color: var(--crimson);
}

.room-pick.active {
  border-left-color: var(--crimson);
}

.form-cols {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 22px 28px;
  padding-top: 18px;
  border-top: 1px solid var(--line);
}

.form-cols .col {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.summary {
  position: sticky;
  top: 90px;
}

@media (max-width: 900px) {
  .done-layout {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 900px) {
  .layout {
    grid-template-columns: 1fr;
  }

  .form-cols {
    grid-template-columns: 1fr;
  }

  .summary {
    position: static;
  }

  .summary {
    position: static;
  }
}
</style>
