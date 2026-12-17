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

const PLATE_PATTERN = /^[A-Z0-9-]{5,10}$/
const CODE_PATTERN = /^[A-Z0-9-]{4,12}$/
const ERRORS = {
  room_not_available: 'Esa habitación ya no está libre: otra recepcionista la ocupó o pasó a limpieza. Elige otra; la lista ya se actualizó.',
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

// Código corto y fácil de dictar para el cliente que no quiere dar su placa (RN-07)
function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const values = crypto.getRandomValues(new Uint32Array(8))
  const raw = Array.from(values, (v) => chars[v % chars.length]).join('')
  form.code = `${raw.slice(0, 4)}-${raw.slice(4)}`
}

function validate() {
  if (form.idMode === 'plate') {
    plateError.value = PLATE_PATTERN.test(form.plate.trim())
      ? ''
      : 'De 5 a 10 caracteres: letras, números o guion. Ejemplo: P-123ABC.'
  } else {
    plateError.value = CODE_PATTERN.test(form.code.trim())
      ? ''
      : 'De 4 a 12 caracteres: letras, números o guion. Puedes generar uno.'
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
    created.value = { ...result, anonymousCode: form.idMode === 'anonymous' ? form.code.trim() : null }
  } catch (error) {
    const code = errorCode(error)
    submitError.value = ERRORS[code] ?? `No se pudo registrar la entrada (${code}).`
    if (code === 'room_not_available') {
      await loadRooms()
      form.roomId = availableRooms.value[0]?.id ?? null
    }
  } finally {
    saving.value = false
  }
}

function newEntry() {
  created.value = null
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
    <section v-else-if="created" class="panel done">
      <h2>Entrada registrada</h2>
      <p>
        Habitación <strong>{{ selectedRoom?.number }}</strong>, turno de {{ selectedShift?.name.toLowerCase() }}.
        Entró a las <strong>{{ formatClock(created.checkInAt) }}</strong> y su turno vence a las
        <strong>{{ formatClock(created.scheduledEndAt) }}</strong>.
      </p>
      <p v-if="created.anonymousCode">
        Código del cliente: <strong class="code">{{ created.anonymousCode }}</strong>. Que lo guarde para sus próximas
        visitas.
      </p>
      <p v-if="Number(created.surchargePercentage) > 0" class="muted">
        Se aplicó el recargo del día de {{ Number(created.surchargePercentage) }} %.
      </p>
      <div class="done-actions">
        <button type="button" class="btn btn-secondary" @click="router.push({ name: 'habitaciones' })">
          Ir al tablero
        </button>
        <button type="button" class="btn btn-primary" @click="newEntry">Registrar otra entrada</button>
      </div>
    </section>

    <p v-else-if="!availableRooms.length" class="empty">
      No hay habitaciones libres en este momento. Revisa el tablero para ver cuándo se liberan.
    </p>

    <form v-else class="layout" novalidate @submit.prevent="submit">
      <section class="panel form">
        <div class="field">
          <label for="checkin-room">Habitación libre</label>
          <select id="checkin-room" v-model="form.roomId" class="input">
            <option v-for="room in availableRooms" :key="room.id" :value="room.id">
              {{ room.number }}, {{ room.roomType }} (garaje {{ room.garageNumber }})
            </option>
          </select>
        </div>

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

        <fieldset class="field">
          <legend>Turno</legend>
          <div class="segmented">
            <label v-for="shift in shifts" :key="shift.id" :class="{ active: form.shiftId === shift.id }">
              <input v-model="form.shiftId" type="radio" :value="shift.id" />
              {{ shift.name }}
              <small v-if="shift.startTime">{{ shift.startTime.slice(0, 5) }}–{{ shift.endTime.slice(0, 5) }}</small>
            </label>
          </div>
        </fieldset>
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
  align-items: baseline;
  justify-content: space-between;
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

@media (max-width: 900px) {
  .layout {
    grid-template-columns: 1fr;
  }

  .summary {
    position: static;
  }
}
</style>
