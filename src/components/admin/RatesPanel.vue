<script setup>
import { computed, onMounted, ref } from 'vue'
import { RATES_CONNECTED, getRates, saveRates } from '@/api/admin'
import { errorCode } from '@/api/http'

const data = ref(null)
const shiftAmounts = ref({}) // `${roomTypeId}-${stayShiftId}` -> monto
const overtimeAmounts = ref({}) // roomTypeId -> monto por hora
const surcharges = ref({}) // isoDay -> porcentaje
const original = ref('')
const loading = ref(true)
const saving = ref(false)
const message = ref({ type: '', text: '' })

function fill(response) {
  data.value = response
  shiftAmounts.value = Object.fromEntries(response.rates.map((r) => [`${r.roomTypeId}-${r.stayShiftId}`, r.amount]))
  overtimeAmounts.value = Object.fromEntries(response.overtime.map((o) => [o.roomTypeId, o.hourlyAmount]))
  surcharges.value = Object.fromEntries(response.surchargeDays.map((d) => [d.isoDay, d.percentage]))
  original.value = snapshot()
}

function snapshot() {
  return JSON.stringify([shiftAmounts.value, overtimeAmounts.value, surcharges.value])
}

onMounted(async () => {
  try {
    fill(await getRates())
  } catch (error) {
    message.value = { type: 'error', text: `No se pudieron cargar las tarifas (${errorCode(error)}).` }
  } finally {
    loading.value = false
  }
})

const dirty = computed(() => data.value && snapshot() !== original.value)

const invalid = computed(() => {
  const money = [...Object.values(shiftAmounts.value), ...Object.values(overtimeAmounts.value)]
  const percents = Object.values(surcharges.value)
  return (
    money.some((v) => !(Number(v) > 0)) || percents.some((v) => v === '' || Number(v) < 0 || Number(v) > 100)
  )
})

function reset() {
  fill(data.value)
  message.value = { type: '', text: '' }
}

async function save() {
  if (invalid.value) return
  saving.value = true
  message.value = { type: '', text: '' }
  try {
    const response = await saveRates({
      rates: Object.entries(shiftAmounts.value).map(([key, amount]) => {
        const [roomTypeId, stayShiftId] = key.split('-').map(Number)
        return { roomTypeId, stayShiftId, amount: Number(amount) }
      }),
      overtime: Object.entries(overtimeAmounts.value).map(([roomTypeId, hourlyAmount]) => ({
        roomTypeId: Number(roomTypeId),
        hourlyAmount: Number(hourlyAmount),
      })),
      surchargeDays: Object.entries(surcharges.value).map(([isoDay, percentage]) => ({
        isoDay: Number(isoDay),
        percentage: Number(percentage),
      })),
    })
    fill(response)
    message.value = { type: 'ok', text: 'Tarifas guardadas. Se aplican a las estancias que empiecen desde hoy.' }
  } catch (error) {
    message.value = { type: 'error', text: `No se pudieron guardar las tarifas (${errorCode(error)}).` }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="rates">
    <p v-if="loading" class="empty">Cargando tarifas…</p>

    <template v-else-if="data">
      <p v-if="!RATES_CONNECTED" class="notice notice-warn">
        Vista previa: el backend todavía no tiene el endpoint de tarifas, así que los cambios no se guardan en el
        servidor.
      </p>
      <section class="block">
        <div class="block-head">
          <h2>Tarifa por turno</h2>
          <p>Montos en quetzales. Los cambios no alteran los cobros ya registrados.</p>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Tipo</th>
                <th v-for="shift in data.stayShifts" :key="shift.id">{{ shift.name }}</th>
                <th>Hora extra</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="type in data.roomTypes" :key="type.id">
                <td class="strong">{{ type.name }}</td>
                <td v-for="shift in data.stayShifts" :key="shift.id">
                  <label class="money">
                    <span>Q</span>
                    <input
                      v-model.number="shiftAmounts[`${type.id}-${shift.id}`]"
                      class="input"
                      type="number"
                      min="0.01"
                      step="0.01"
                      :aria-label="`${type.name}, ${shift.name}`"
                    />
                  </label>
                </td>
                <td>
                  <label class="money">
                    <span>Q</span>
                    <input
                      v-model.number="overtimeAmounts[type.id]"
                      class="input"
                      type="number"
                      min="0.01"
                      step="0.01"
                      :aria-label="`${type.name}, hora extra`"
                    />
                  </label>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="block">
        <div class="block-head">
          <h2>Recargo por día</h2>
          <p>Se suma a la tarifa del turno y a la hora extra.</p>
        </div>
        <div class="days">
          <label v-for="day in data.surchargeDays" :key="day.isoDay" class="day">
            <span>{{ day.name }}</span>
            <span class="percent">
              <input
                v-model.number="surcharges[day.isoDay]"
                class="input"
                type="number"
                min="0"
                max="100"
                step="1"
              />
              %
            </span>
          </label>
        </div>
      </section>

      <p v-if="invalid" class="notice notice-error">
        Los montos deben ser mayores que cero y los recargos estar entre 0 y 100 %.
      </p>
      <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
        {{ message.text }}
      </p>

      <div class="actions">
        <button type="button" class="btn btn-secondary" :disabled="!dirty || saving" @click="reset">
          Descartar cambios
        </button>
        <button type="button" class="btn btn-primary" :disabled="!dirty || invalid || saving" @click="save">
          {{ saving ? 'Guardando…' : 'Guardar tarifas' }}
        </button>
      </div>
    </template>

    <p v-else-if="message.text" class="notice notice-error">{{ message.text }}</p>
  </div>
</template>

<style scoped>
.rates {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.block {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.block-head h2 {
  font-size: 18px;
}

.block-head p {
  margin: 4px 0 0;
  color: var(--ink-2);
  font-size: 14px;
}

.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--surface);
}

.table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}

.table th {
  padding: 12px 16px;
  border-bottom: 1px solid var(--line);
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 600;
  text-align: left;
  white-space: nowrap;
}

.table td {
  padding: 10px 16px;
  border-bottom: 1px solid var(--line);
}

.table tbody tr:last-child td {
  border-bottom: none;
}

.strong {
  font-weight: 700;
}

.money {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--ink-2);
}

.money .input,
.percent .input {
  width: 100px;
  height: 40px;
  font-variant-numeric: tabular-nums;
}

.days {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 10px;
}

.day {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
  font-size: 14px;
  font-weight: 600;
}

.percent {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--ink-2);
}

.percent .input {
  width: 80px;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.empty {
  margin: 0;
  padding: 28px;
  border: 1px dashed var(--line);
  border-radius: 16px;
  color: var(--ink-2);
}

@media (max-width: 560px) {
  .actions .btn {
    flex: 1;
  }
}
</style>
