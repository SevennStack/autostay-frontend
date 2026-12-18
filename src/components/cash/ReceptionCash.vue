<script setup>
import { onMounted, reactive, ref } from 'vue'
import CloseCashDialog from './CloseCashDialog.vue'
import { getCashShiftSummary, getCurrentCashShift, getStaffShifts, openCashShift } from '@/api/cash'
import { errorCode } from '@/api/http'
import { formatQ } from '@/utils/money'
import { formatClock } from '@/utils/time'

const ERRORS = {
  cash_register_already_open: 'Ya tienes una caja abierta en ese turno. La pantalla se actualizó.',
  staff_shift_not_found: 'Ese turno no está configurado en el sistema. Avisa al administrador.',
  forbidden: 'Solo recepción puede abrir su propia caja.',
  invalid_request: 'Revisa el fondo inicial.',
  network_error: 'No hay conexión con el servidor.',
}

const loading = ref(true)
const error = ref('')
const staffShifts = ref([])
const summary = ref(null) // caja abierta con sus totales
const closedResult = ref(null) // cierre recién hecho

const form = reactive({ staffShiftId: null, openingAmount: '' })
const opening = ref(false)
const openError = ref('')
const closeOpen = ref(false)

// Sugiere el turno según la hora; la recepcionista puede cambiarlo
function currentStaffShift(shifts) {
  const hour = new Date().getHours()
  return shifts.find((s) => {
    const start = Number(s.startTime.slice(0, 2))
    const end = Number(s.endTime.slice(0, 2))
    return start < end ? hour >= start && hour < end : hour >= start || hour < end
  })
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [shifts, current] = await Promise.all([getStaffShifts(), getCurrentCashShift()])
    staffShifts.value = shifts
    form.staffShiftId = currentStaffShift(shifts)?.id ?? shifts[0]?.id
    summary.value = current ? await getCashShiftSummary(current.id) : null
  } catch (e) {
    error.value = `No se pudo consultar tu caja (${errorCode(e)}).`
  } finally {
    loading.value = false
  }
}

onMounted(load)

async function open() {
  openError.value = ''
  if (form.openingAmount === '' || Number(form.openingAmount) < 0) {
    openError.value = 'Ingresa el fondo inicial, aunque sea Q0.'
    return
  }
  opening.value = true
  try {
    const shift = await openCashShift({ staffShiftId: form.staffShiftId, openingAmount: Number(form.openingAmount) })
    closedResult.value = null
    summary.value = await getCashShiftSummary(shift.id)
  } catch (e) {
    const code = errorCode(e)
    openError.value = ERRORS[code] ?? `No se pudo abrir la caja (${code}).`
    if (code === 'cash_register_already_open') load()
  } finally {
    opening.value = false
  }
}

function onClosed(result) {
  closeOpen.value = false
  closedResult.value = result
  summary.value = null
  form.openingAmount = ''
}
</script>

<template>
  <div class="reception-cash">
    <p v-if="loading" class="empty-state">Consultando tu caja…</p>
    <p v-else-if="error" class="notice notice-error">{{ error }}</p>

    <template v-else>
      <!-- Resultado del cierre -->
      <section v-if="closedResult" class="panel result">
        <h2>Caja cerrada</h2>
        <dl class="totals">
          <div>
            <dt>Esperado</dt>
            <dd>{{ formatQ(closedResult.expectedCash) }}</dd>
          </div>
          <div>
            <dt>Declarado</dt>
            <dd>{{ formatQ(closedResult.declaredCash) }}</dd>
          </div>
          <div>
            <dt>Diferencia</dt>
            <dd :class="{ short: closedResult.difference < 0, over: closedResult.difference > 0 }">
              {{ formatQ(closedResult.difference) }}
            </dd>
          </div>
        </dl>
        <p v-if="closedResult.closingComment" class="muted">“{{ closedResult.closingComment }}”</p>
        <p class="muted">Si hace falta corregir algo, solo gerencia puede reabrirla.</p>
      </section>

      <!-- Caja abierta -->
      <section v-if="summary" class="panel open-cash">
        <header class="head">
          <div>
            <span class="pill"><i></i>Abierta</span>
            <h2>Turno de {{ summary.staffShift?.toLowerCase() }}</h2>
            <p class="muted">
              Desde las {{ formatClock(summary.openedAt) }} con un fondo de {{ formatQ(summary.openingAmount) }}.
            </p>
          </div>
          <button type="button" class="btn btn-primary close-btn" @click="closeOpen = true">Cerrar caja</button>
        </header>

        <div v-if="summary.methods" class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Método</th>
                <th class="num">Cobros</th>
                <th class="num">Monto</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="m in summary.methods" :key="m.method">
                <td>{{ m.method }}</td>
                <td class="num">{{ m.count }}</td>
                <td class="num">{{ formatQ(m.amount) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <dl v-if="summary.methods" class="totals">
          <div>
            <dt>Fondo inicial</dt>
            <dd>{{ formatQ(summary.openingAmount) }}</dd>
          </div>
          <div>
            <dt>Total cobrado</dt>
            <dd>{{ formatQ(summary.totalCharged) }}</dd>
          </div>
          <div>
            <dt>Efectivo esperado en caja</dt>
            <dd>{{ formatQ(summary.expectedCash) }}</dd>
          </div>
        </dl>
        <dl v-else-if="summary.expectedCash !== null && summary.expectedCash !== undefined" class="totals">
          <div>
            <dt>Fondo inicial</dt>
            <dd>{{ formatQ(summary.openingAmount) }}</dd>
          </div>
          <div>
            <dt>Cobrado en efectivo</dt>
            <dd>{{ formatQ(summary.cashPayments) }}</dd>
          </div>
          <div v-if="summary.cashRefunds">
            <dt>Devoluciones en efectivo</dt>
            <dd>−{{ formatQ(summary.cashRefunds) }}</dd>
          </div>
          <div>
            <dt>Efectivo esperado en caja</dt>
            <dd>{{ formatQ(summary.expectedCash) }}</dd>
          </div>
        </dl>
        <p v-else class="muted">
          Los cobros y anticipos de tu turno se registran en esta caja. El efectivo esperado se calcula al cerrarla.
        </p>
        <button v-if="summary.methods || summary.expectedCash != null" type="button" class="text-btn refresh" @click="load">
          Actualizar totales
        </button>
      </section>

      <!-- Sin caja abierta -->
      <div v-else class="open-layout">
      <form class="panel open-form" novalidate @submit.prevent="open">
        <h2>Abrir caja</h2>
        <p class="muted">Necesitas una caja abierta para cobrar salidas y anticipos.</p>

        <fieldset class="field">
          <legend>Turno</legend>
          <div class="choices">
            <label v-for="s in staffShifts" :key="s.id" :class="{ active: form.staffShiftId === s.id }">
              <input v-model="form.staffShiftId" type="radio" :value="s.id" />
              {{ s.name }}
              <small>{{ s.startTime.slice(0, 5) }}–{{ s.endTime.slice(0, 5) }}</small>
            </label>
          </div>
        </fieldset>

        <div class="field amount">
          <label for="cash-opening">Fondo inicial</label>
          <input
            id="cash-opening"
            v-model="form.openingAmount"
            class="input"
            type="number"
            min="0"
            step="0.01"
            inputmode="decimal"
          />
        </div>

        <p v-if="openError" class="notice notice-error" role="alert">{{ openError }}</p>

        <button type="submit" class="btn btn-primary" :disabled="opening">
          {{ opening ? 'Abriendo…' : 'Abrir caja' }}
        </button>
      </form>

      <aside class="panel flow">
        <h3>Cómo funciona tu caja</h3>
        <ol>
          <li>
            <strong>Ábrela al iniciar el turno</strong>
            <span>Cuenta el efectivo del cajón y escríbelo como fondo inicial.</span>
          </li>
          <li>
            <strong>Cobra salidas y anticipos</strong>
            <span>Cada cobro queda registrado en esta caja con su método de pago.</span>
          </li>
          <li>
            <strong>Ciérrala al terminar</strong>
            <span>Declara el efectivo contado; el sistema lo compara con lo esperado.</span>
          </li>
        </ol>
      </aside>
      </div>
    </template>

    <CloseCashDialog :open="closeOpen" :summary="summary" @close="closeOpen = false" @closed="onClosed" />
  </div>
</template>

<style scoped>
.reception-cash {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.open-cash .table-wrap {
  order: 3;
}

.refresh {
  order: 4;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--ok) 16%, transparent);
  color: var(--ok);
  font-size: 12px;
  font-weight: 700;
}

.pill i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ok);
}

.close-btn {
  min-width: 160px;
  height: 46px;
}

.open-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 20px;
  align-items: start;
}

.flow h3 {
  margin: 0;
  font-size: 16px;
}

.flow ol {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: step;
}

.flow li {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-left: 40px;
  counter-increment: step;
}

.flow li::before {
  content: counter(step);
  position: absolute;
  top: 0;
  left: 0;
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  border-radius: 50%;
  background: var(--crimson-soft);
  font-weight: 800;
}

.flow li span {
  color: var(--ink-2);
  font-size: 13px;
}

@media (max-width: 860px) {
  .open-layout {
    grid-template-columns: 1fr;
  }
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.panel h2 {
  font-size: 21px;
}

.panel p {
  margin: 0;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.head p {
  margin-top: 4px;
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

.choices small {
  color: var(--ink-2);
  font-weight: 500;
}

.amount {
  max-width: 260px;
}

.open-form .btn {
  align-self: flex-start;
}

.totals {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 12px;
  margin: 0;
}

.totals > div {
  padding: 16px 18px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--bg);
}

.totals > div:last-child {
  border-color: var(--crimson);
  background: var(--crimson-soft);
}

.totals dt {
  color: var(--ink-2);
  font-size: 13px;
}

.totals dd {
  margin: 4px 0 0;
  font-size: 26px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.short {
  color: var(--danger);
}

.over {
  color: var(--alert);
}

.refresh {
  align-self: flex-start;
}
</style>
