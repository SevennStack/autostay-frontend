<script setup>
import { computed, reactive, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import { createReservation, quoteReservation } from '@/api/reservations'
import { errorCode } from '@/api/http'
import { formatQ } from '@/utils/money'
import { formatClock, toLocalIso } from '@/utils/time'
import { CODE_HINT, CODE_PATTERN, PLATE_HINT, PLATE_PATTERN, generateCustomerCode } from '@/utils/customer'

const ERRORS = {
  room_not_available: 'Esa habitación ya no está libre. Elige otra.',
  concurrent_update: 'Otra recepcionista tomó esa habitación al mismo tiempo. Elige otra.',
  room_already_reserved: 'Esa habitación ya tiene una reserva pendiente.',
  cash_register_closed: 'Abre tu caja para cobrar el anticipo.',
  arrival_in_past: 'La hora de llegada debe ser futura.',
  expected_arrival_must_be_future: 'La hora de llegada debe ser futura.',
  reservation_estimate_invalid: 'No se pudo calcular el monto para ese turno y hora. Prueba otra hora.',
  pricing_configuration_not_found: 'No hay tarifa configurada para ese tipo y turno.',
  invalid_license_plate: 'La placa no tiene un formato válido.',
  outside_stay_shift_schedule: 'El turno noche solo se vende de 22:00 a 06:00.',
  customer_identifier_conflict: 'La placa y el código pertenecen a clientes distintos.',
  network_error: 'No hay conexión con el servidor.',
}

const props = defineProps({
  open: { type: Boolean, default: false },
  rooms: { type: Array, required: true }, // habitaciones libres
  shifts: { type: Array, required: true },
  methods: { type: Array, required: true },
})

const emit = defineEmits(['close', 'saved'])

const form = reactive({
  roomId: null,
  shiftId: null,
  idMode: 'plate',
  plate: '',
  code: '',
  arrival: '',
  paymentMethodId: null,
  reference: '',
})
const idError = ref('')
const error = ref('')
const saving = ref(false)
const quote = ref(null)
const quoteError = ref('')

// "2026-12-17T19:30" para el input datetime-local
function inputValue(date) {
  return toLocalIso(date).slice(0, 16)
}

const minArrival = computed(() => inputValue(new Date()))
const selectedMethod = computed(() => props.methods.find((m) => m.id === form.paymentMethodId))

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const nextHour = new Date(Date.now() + 60 * 60_000)
    nextHour.setMinutes(Math.ceil(nextHour.getMinutes() / 15) * 15, 0, 0)
    Object.assign(form, {
      roomId: props.rooms[0]?.id ?? null,
      shiftId: props.shifts[0]?.id ?? null,
      idMode: 'plate',
      plate: '',
      code: '',
      arrival: inputValue(nextHour),
      paymentMethodId: props.methods[0]?.id ?? null,
      reference: '',
    })
    idError.value = ''
    error.value = ''
  },
)

watch(
  () => [form.plate, form.code],
  ([plate, code]) => {
    if (plate !== plate.toUpperCase()) form.plate = plate.toUpperCase()
    if (code !== code.toUpperCase()) form.code = code.toUpperCase()
  },
)

// El anticipo lo calcula el servidor con el porcentaje configurado (RN-04)
let quoteRequest = 0
watch(
  () => [props.open, form.roomId, form.shiftId, form.arrival],
  async ([open]) => {
    quote.value = null
    quoteError.value = ''
    if (!open || !form.roomId || !form.shiftId || !form.arrival) return
    const request = ++quoteRequest
    try {
      const result = await quoteReservation({
        roomId: form.roomId,
        stayShiftId: form.shiftId,
        expectedArrivalAt: new Date(form.arrival).toISOString(),
      })
      if (request === quoteRequest) quote.value = result
    } catch (e) {
      const code = errorCode(e)
      if (request === quoteRequest) quoteError.value = ERRORS[code] ?? `No se pudo calcular el anticipo (${code}).`
    }
  },
)

async function submit() {
  error.value = ''
  idError.value =
    form.idMode === 'plate'
      ? PLATE_PATTERN.test(form.plate.trim()) ? '' : PLATE_HINT
      : CODE_PATTERN.test(form.code.trim()) ? '' : CODE_HINT
  if (idError.value || !quote.value) return
  saving.value = true
  try {
    const created = await createReservation({
      roomId: form.roomId,
      stayShiftId: form.shiftId,
      licensePlate: form.idMode === 'plate' ? form.plate.trim() : null,
      anonymousCode: form.idMode === 'anonymous' ? form.code.trim() : null,
      expectedArrivalAt: new Date(form.arrival).toISOString(),
      payment: { paymentMethodId: form.paymentMethodId, reference: form.reference || null },
    })
    emit('saved', created)
  } catch (e) {
    const code = errorCode(e)
    error.value = ERRORS[code] ?? `No se pudo crear la reserva (${code}).`
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog :open="open" title="Nueva reserva" wide @close="emit('close')">
    <form class="reservation-form" novalidate @submit.prevent="submit">
      <div class="form-grid">
        <div class="field">
          <label for="res-room">Habitación libre</label>
          <select id="res-room" v-model="form.roomId" class="input">
            <option v-for="room in rooms" :key="room.id" :value="room.id">{{ room.number }}, {{ room.roomType }}</option>
          </select>
        </div>
        <div class="field">
          <label for="res-arrival">Llegada pactada</label>
          <input id="res-arrival" v-model="form.arrival" class="input" type="datetime-local" :min="minArrival" />
        </div>
      </div>

      <fieldset class="field">
        <legend>Turno</legend>
        <div class="choices">
          <label v-for="shift in shifts" :key="shift.id" :class="{ active: form.shiftId === shift.id }">
            <input v-model="form.shiftId" type="radio" :value="shift.id" />
            {{ shift.name }}
          </label>
        </div>
      </fieldset>

      <fieldset class="field">
        <legend>Cliente</legend>
        <div class="choices">
          <label :class="{ active: form.idMode === 'plate' }">
            <input v-model="form.idMode" type="radio" value="plate" />
            Placa
          </label>
          <label :class="{ active: form.idMode === 'anonymous' }">
            <input v-model="form.idMode" type="radio" value="anonymous" />
            Código anónimo
          </label>
        </div>
        <input
          v-if="form.idMode === 'plate'"
          v-model.trim="form.plate"
          class="input id-input"
          maxlength="10"
          placeholder="P-123ABC"
          aria-label="Placa"
          :aria-invalid="Boolean(idError)"
        />
        <div v-else class="code-row">
          <input
            v-model.trim="form.code"
            class="input id-input"
            maxlength="12"
            placeholder="AB12-CD34"
            aria-label="Código del cliente"
            :aria-invalid="Boolean(idError)"
          />
          <button type="button" class="btn btn-secondary" @click="form.code = generateCustomerCode()">Generar</button>
        </div>
        <span v-if="idError" class="field-error">{{ idError }}</span>
      </fieldset>

      <section class="deposit">
        <p v-if="quoteError" class="field-error">{{ quoteError }}</p>
        <template v-else-if="quote">
          <p>
            <span>Monto estimado del turno</span>
            <strong>{{ formatQ(quote.estimatedAmount) }}</strong>
          </p>
          <p class="due">
            <span>Anticipo del {{ Number(quote.depositPercentage) }} % a cobrar ahora</span>
            <strong>{{ formatQ(quote.depositAmount) }}</strong>
          </p>
          <p class="muted small">
            Si el cliente no llega antes de las {{ formatClock(quote.expiresAt) }}, la reserva se cancela, la habitación
            vuelve a Libre y el anticipo se retiene.
            <template v-if="quote.approximate"> El monto exacto lo confirma el servidor al reservar.</template>
          </p>
        </template>
        <p v-else class="muted small">Calculando el anticipo…</p>
      </section>

      <div class="form-grid">
        <div class="field">
          <label for="res-method">Pago del anticipo</label>
          <select id="res-method" v-model="form.paymentMethodId" class="input">
            <option v-for="m in methods" :key="m.id" :value="m.id">{{ m.name }}</option>
          </select>
        </div>
        <div v-if="selectedMethod && !selectedMethod.isCash" class="field">
          <label for="res-ref">Autorización</label>
          <input id="res-ref" v-model.trim="form.reference" class="input" maxlength="40" placeholder="Opcional" />
        </div>
      </div>

      <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>

      <div class="form-actions">
        <button type="button" class="btn btn-secondary" @click="emit('close')">Cancelar</button>
        <button type="submit" class="btn btn-primary" :disabled="saving || !quote">
          {{ saving ? 'Reservando…' : 'Reservar y cobrar anticipo' }}
        </button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.reservation-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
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

.id-input {
  margin-top: 8px;
}

.code-row {
  display: flex;
  gap: 8px;
}

.code-row .btn {
  height: 48px;
  margin-top: 8px;
}

.deposit {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--bg);
}

.deposit p {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin: 0;
}

.deposit strong {
  font-variant-numeric: tabular-nums;
}

.due strong {
  font-size: 20px;
}

.small {
  font-size: 13px;
}
</style>
