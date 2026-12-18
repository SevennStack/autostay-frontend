<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import AppPagination from '@/components/AppPagination.vue'
import CloseCashDialog from './CloseCashDialog.vue'
import { getCashShiftSummary, getCashShifts, reopenCashShift } from '@/api/cash'
import { errorCode } from '@/api/http'
import { formatQ } from '@/utils/money'
import { formatMinutes } from '@/utils/time'

const ERRORS = {
  cash_register_not_closed: 'Esa caja ya está abierta. La lista se actualizó.',
  reopen_reason_required: 'Explica por qué se reabre la caja.',
  invalid_reopening_reason: 'Explica por qué se reabre la caja (máximo 500 caracteres).',
  cash_register_not_found: 'Esa caja ya no existe o es de otra sucursal.',
  forbidden: 'Solo gerencia puede reabrir cajas cerradas.',
  network_error: 'No hay conexión con el servidor.',
}

const shifts = ref([])
const pageInfo = ref({ page: 0, totalPages: 1, totalElements: 0 })
const page = ref(0)
const status = ref('')
const loading = ref(true)
const message = ref({ type: '', text: '' })

const closing = ref(null) // resumen de la caja que se va a cerrar
const reopening = ref(null)
const reason = ref('')
const reopenError = ref('')
const saving = ref(false)
const detail = ref(null) // caja con reaperturas para ver su historial
const openShifts = ref([]) // todas las abiertas, para los recuadros de arriba

// Una caja abierta más de un turno largo probablemente se olvidó cerrar
const STALE_HOURS = 12

function openMinutes(shift) {
  return (Date.now() - new Date(shift.openedAt).getTime()) / 60_000
}

function isStale(shift) {
  return shift.status === 'OPEN' && openMinutes(shift) > STALE_HOURS * 60
}

function openFor(shift) {
  const minutes = openMinutes(shift)
  return minutes >= 1440 ? `${Math.floor(minutes / 1440)} d ${Math.floor((minutes % 1440) / 60)} h` : formatMinutes(minutes)
}

const closedShown = computed(() => shifts.value.filter((s) => s.status === 'CLOSED'))
const kpis = computed(() => ({
  open: openShifts.value.length,
  stale: openShifts.value.filter(isStale).length,
  difference: closedShown.value.reduce((sum, s) => sum + Number(s.difference || 0), 0),
  withDifference: closedShown.value.filter((s) => Number(s.difference) !== 0).length,
}))

// Filas de la tabla con un encabezado por día de apertura
const rows = computed(() => {
  const out = []
  let lastDay = null
  for (const shift of shifts.value) {
    const day = new Date(shift.openedAt).toLocaleDateString('es-GT', { weekday: 'long', day: 'numeric', month: 'long' })
    if (day !== lastDay) {
      out.push({ day, key: `d-${day}` })
      lastDay = day
    }
    out.push({ shift, key: shift.id })
  }
  return out
})

async function loadOpen() {
  try {
    openShifts.value = (await getCashShifts({ status: 'OPEN', page: 0, size: 50 })).content
  } catch {
    openShifts.value = []
  }
}

async function load() {
  loading.value = true
  try {
    const result = await getCashShifts({ status: status.value, page: page.value, size: 15 })
    shifts.value = result.content
    pageInfo.value = result
  } catch (e) {
    message.value = { type: 'error', text: `No se pudieron cargar las cajas (${errorCode(e)}).` }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  loadOpen()
})
watch(status, () => {
  page.value = 0
  load()
})

function changePage(value) {
  page.value = value
  load()
}

async function startClose(shift) {
  try {
    closing.value = await getCashShiftSummary(shift.id)
  } catch (e) {
    message.value = { type: 'error', text: `No se pudo leer la caja (${errorCode(e)}).` }
  }
}

function onClosed(result) {
  closing.value = null
  loadOpen()
  message.value = { type: 'ok', text: `Caja de ${result.cashierName} cerrada con diferencia de ${formatQ(result.difference)}.` }
  load()
}

function startReopen(shift) {
  reopening.value = shift
  reason.value = ''
  reopenError.value = ''
}

async function confirmReopen() {
  reopenError.value = ''
  if (!reason.value.trim()) {
    reopenError.value = ERRORS.reopen_reason_required
    return
  }
  saving.value = true
  try {
    const result = await reopenCashShift(reopening.value.id, reason.value.trim())
    message.value = { type: 'ok', text: `Caja de ${result.cashierName} reabierta. El motivo quedó en la bitácora.` }
    reopening.value = null
    load()
    loadOpen()
  } catch (e) {
    const code = errorCode(e)
    reopenError.value = ERRORS[code] ?? `No se pudo reabrir la caja (${code}).`
    if (code === 'cash_register_not_closed') load()
  } finally {
    saving.value = false
  }
}

function formatDate(iso) {
  return iso ? new Date(iso).toLocaleString('es-GT', { dateStyle: 'short', timeStyle: 'short', hour12: false }) : '—'
}
</script>

<template>
  <div class="manager-cash">
    <div class="kpis">
      <div class="kpi">
        <span>Cajas abiertas</span>
        <strong>{{ kpis.open }}</strong>
      </div>
      <div class="kpi" :class="{ danger: kpis.stale }">
        <span>Abiertas más de {{ STALE_HOURS }} h</span>
        <strong>{{ kpis.stale }}</strong>
        <small v-if="kpis.stale">Probablemente se olvidó cerrarlas</small>
      </div>
      <div class="kpi">
        <span>Cierres con diferencia</span>
        <strong>{{ kpis.withDifference }} <small>de {{ closedShown.length }}</small></strong>
        <small>en la lista</small>
      </div>
      <div class="kpi" :class="{ warn: kpis.difference > 0, danger: kpis.difference < 0 }">
        <span>Diferencia acumulada</span>
        <strong>{{ formatQ(kpis.difference) }}</strong>
        <small>{{ kpis.difference < 0 ? 'faltante' : kpis.difference > 0 ? 'sobrante' : 'cuadre exacto' }}, en la lista</small>
      </div>
    </div>

    <div class="toolbar">
      <select v-model="status" class="input" aria-label="Filtrar por estado">
        <option value="">Abiertas y cerradas</option>
        <option value="OPEN">Solo abiertas</option>
        <option value="CLOSED">Solo cerradas</option>
      </select>
      <button type="button" class="btn btn-secondary" :disabled="loading" @click="load">Actualizar</button>
    </div>

    <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
      {{ message.text }}
    </p>

    <p v-if="loading" class="empty-state">Cargando cajas…</p>
    <p v-else-if="!shifts.length" class="empty-state">No hay cajas con este filtro.</p>

    <div v-else class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Recepcionista</th>
            <th>Turno</th>
            <th>Apertura</th>
            <th>Cierre</th>
            <th class="num">Esperado</th>
            <th class="num">Declarado</th>
            <th class="num">Diferencia</th>
            <th>Estado</th>
            <th><span class="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          <template v-for="row in rows" :key="row.key">
          <tr v-if="row.day" class="day-row">
            <td colspan="9">{{ row.day }}</td>
          </tr>
          <tr v-else :class="{ stale: isStale(row.shift) }">
            <td>
              <strong class="who">{{ row.shift.cashierName }}</strong>
              <small v-if="isStale(row.shift)" class="stale-note">Abierta hace {{ openFor(row.shift) }}</small>
            </td>
            <td>{{ row.shift.staffShift }}</td>
            <td>{{ formatDate(row.shift.openedAt) }}</td>
            <td>{{ formatDate(row.shift.closedAt) }}</td>
            <td class="num">{{ row.shift.status === 'CLOSED' ? formatQ(row.shift.expectedCash) : '—' }}</td>
            <td class="num">{{ row.shift.status === 'CLOSED' ? formatQ(row.shift.declaredCash) : '—' }}</td>
            <td
              class="num"
              :class="{ short: row.shift.difference < 0, over: row.shift.difference > 0 }"
              :title="row.shift.closingComment ?? undefined"
            >
              {{ row.shift.status === 'CLOSED' ? formatQ(row.shift.difference) : '—' }}
              <small v-if="row.shift.status === 'CLOSED' && row.shift.closingComment" class="comment">
                {{ row.shift.closingComment }}
              </small>
            </td>
            <td>
              <span class="tag" :class="isStale(row.shift) ? 'tag-danger' : row.shift.status === 'OPEN' ? 'tag-ok' : ''">
                {{ isStale(row.shift) ? 'Sin cerrar' : row.shift.status === 'OPEN' ? 'Abierta' : 'Cerrada' }}
              </span>
              <button v-if="row.shift.reopenings?.length" type="button" class="text-btn small" @click="detail = row.shift">
                {{ row.shift.reopenings.length }} reapertura(s)
              </button>
            </td>
            <td class="actions">
              <button v-if="row.shift.status === 'OPEN'" type="button" class="text-btn" @click="startClose(row.shift)">
                Cerrar
              </button>
              <button v-else type="button" class="text-btn" @click="startReopen(row.shift)">Reabrir</button>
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
      label="cajas"
      singular="caja"
      @change="changePage"
    />

    <CloseCashDialog :open="Boolean(closing)" :summary="closing" @close="closing = null" @closed="onClosed" />

    <AppDialog
      :open="Boolean(reopening)"
      :title="reopening ? `Reabrir la caja de ${reopening.cashierName}` : ''"
      @close="reopening = null"
    >
      <form v-if="reopening" class="reopen" novalidate @submit.prevent="confirmReopen">
        <p class="muted">
          Cerró con diferencia de <strong>{{ formatQ(reopening.difference) }}</strong>.
          <template v-if="reopening.closingComment"> Comentario: “{{ reopening.closingComment }}”</template>
        </p>
        <div class="field">
          <label for="reopen-reason">Motivo de la reapertura</label>
          <textarea id="reopen-reason" v-model="reason" class="input textarea" rows="3" maxlength="500"></textarea>
        </div>
        <p v-if="reopenError" class="notice notice-error" role="alert">{{ reopenError }}</p>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" @click="reopening = null">Cancelar</button>
          <button type="submit" class="btn btn-primary" :disabled="saving">
            {{ saving ? 'Reabriendo…' : 'Reabrir caja' }}
          </button>
        </div>
      </form>
    </AppDialog>

    <AppDialog :open="Boolean(detail)" title="Reaperturas de la caja" @close="detail = null">
      <ul v-if="detail" class="history">
        <li v-for="(r, index) in detail.reopenings" :key="index">
          <strong>{{ formatDate(r.reopenedAt) }}</strong>, {{ r.managerName }}
          <span class="muted">Diferencia anterior {{ formatQ(r.previousDifference) }}. {{ r.reason }}</span>
        </li>
      </ul>
    </AppDialog>
  </div>
</template>

<style scoped>
.manager-cash {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.kpis {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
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
  font-size: 28px;
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.kpi strong small {
  color: var(--ink-2);
  font-size: 14px;
  font-weight: 600;
}

.kpi > small {
  color: var(--ink-2);
  font-size: 12px;
}

.kpi.warn {
  --tone: var(--alert);
}

.kpi.danger {
  --tone: var(--danger);
  border-color: color-mix(in srgb, var(--danger) 55%, var(--line));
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

tr.stale td {
  background: color-mix(in srgb, var(--danger) 8%, transparent);
}

tr.stale td:first-child {
  box-shadow: inset 3px 0 0 var(--danger);
}

.who {
  display: block;
  font-weight: 600;
}

.stale-note {
  color: var(--danger);
  font-size: 12px;
  font-weight: 700;
}

@media (max-width: 900px) {
  .kpis {
    grid-template-columns: repeat(2, 1fr);
  }
}

.table td {
  white-space: nowrap;
}

.short {
  color: var(--danger);
  font-weight: 700;
}

.over {
  color: var(--alert);
  font-weight: 700;
}

.actions {
  text-align: right;
}

.comment {
  display: block;
  max-width: 220px;
  overflow: hidden;
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 500;
  text-overflow: ellipsis;
}

.small {
  font-size: 13px;
}

.text-btn.small {
  display: block;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}

.reopen {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.reopen p {
  margin: 0;
}

.textarea {
  height: auto;
  padding: 10px 14px;
  resize: vertical;
}

.history {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.history span {
  display: block;
  font-size: 14px;
}
</style>
