<script setup>
import { onMounted, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import AppPagination from '@/components/AppPagination.vue'
import CloseCashDialog from './CloseCashDialog.vue'
import { getCashShiftSummary, getCashShifts, reopenCashShift } from '@/api/cash'
import { errorCode } from '@/api/http'
import { formatQ } from '@/utils/money'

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

onMounted(load)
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
          <tr v-for="shift in shifts" :key="shift.id">
            <td>{{ shift.cashierName }}</td>
            <td>{{ shift.staffShift }}</td>
            <td>{{ formatDate(shift.openedAt) }}</td>
            <td>{{ formatDate(shift.closedAt) }}</td>
            <td class="num">{{ shift.status === 'CLOSED' ? formatQ(shift.expectedCash) : '—' }}</td>
            <td class="num">{{ shift.status === 'CLOSED' ? formatQ(shift.declaredCash) : '—' }}</td>
            <td
              class="num"
              :class="{ short: shift.difference < 0, over: shift.difference > 0 }"
              :title="shift.closingComment ?? undefined"
            >
              {{ shift.status === 'CLOSED' ? formatQ(shift.difference) : '—' }}
              <small v-if="shift.status === 'CLOSED' && shift.closingComment" class="comment">
                {{ shift.closingComment }}
              </small>
            </td>
            <td>
              <span class="tag" :class="shift.status === 'OPEN' ? 'tag-ok' : ''">
                {{ shift.status === 'OPEN' ? 'Abierta' : 'Cerrada' }}
              </span>
              <button v-if="shift.reopenings?.length" type="button" class="text-btn small" @click="detail = shift">
                {{ shift.reopenings.length }} reapertura(s)
              </button>
            </td>
            <td class="actions">
              <button v-if="shift.status === 'OPEN'" type="button" class="text-btn" @click="startClose(shift)">
                Cerrar
              </button>
              <button v-else type="button" class="text-btn" @click="startReopen(shift)">Reabrir</button>
            </td>
          </tr>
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
