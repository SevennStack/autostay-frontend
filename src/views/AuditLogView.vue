<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import AppPagination from '@/components/AppPagination.vue'
import { AUDIT_CONNECTED, getAuditLog } from '@/api/audit'
import { errorCode } from '@/api/http'

// Tablas auditadas por los triggers de V15: toda operación que mueve dinero (RN-08)
const TABLES = {
  stay: 'Estancia',
  charge: 'Cobro',
  payment: 'Pago',
  cash_register_shift: 'Caja',
  cash_register_reopening: 'Reapertura de caja',
  reservation: 'Reserva',
  customer_order: 'Pedido',
  customer_order_item: 'Detalle de pedido',
  rate: 'Tarifa',
  overtime_rate: 'Tarifa de hora extra',
}

const OPERATIONS = { INSERT: 'Alta', UPDATE: 'Cambio' }

// Nombres legibles de los campos y estados más comunes; el resto se muestra tal cual
const FIELDS = {
  status: 'Estado',
  amount: 'Monto',
  total: 'Total',
  total_amount: 'Total',
  quantity: 'Cantidad',
  unit_price: 'Precio',
  price: 'Precio',
  difference: 'Diferencia',
  declared_cash: 'Declarado',
  expected_cash: 'Esperado',
  opening_amount: 'Fondo inicial',
  check_out_at: 'Salida',
  delivered_at: 'Entregado',
  voided: 'Anulado',
  reason: 'Motivo',
}
const VALUES = {
  PENDING: 'Pendiente',
  PREPARING: 'En preparación',
  DELIVERED: 'Entregado',
  CANCELLED: 'Anulado',
  ACTIVE: 'Activa',
  COMPLETED: 'Cerrada',
  OPEN: 'Abierta',
  CLOSED: 'Cerrada',
  CONFIRMED: 'Confirmada',
  NO_SHOW: 'No llegó',
  ISSUED: 'Emitido',
  PAID: 'Pagado',
  VOIDED: 'Anulado',
}
const NOISE = new Set(['id', 'created_at', 'updated_at', 'version'])

const entries = ref([])
const pageInfo = ref({ page: 0, totalPages: 1, totalElements: 0 })
const page = ref(0)
const loading = ref(true)
const error = ref('')
const filters = reactive({ tableName: '', operation: '', from: '', to: '' })
const expanded = ref(new Set())

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await getAuditLog({ ...filters, page: page.value, size: 20 })
    entries.value = result.content
    pageInfo.value = result
  } catch (e) {
    const code = errorCode(e)
    error.value = code === 'forbidden' ? 'Solo gerencia puede consultar la bitácora.' : `No se pudo cargar la bitácora (${code}).`
  } finally {
    loading.value = false
  }
}

onMounted(load)

watch(filters, () => {
  page.value = 0
  load()
})

function changePage(value) {
  page.value = value
  load()
}

function toggle(id) {
  const next = new Set(expanded.value)
  next.has(id) ? next.delete(id) : next.add(id)
  expanded.value = next
}

// Campos que cambiaron, con su valor anterior y el nuevo
function changes(entry) {
  const keys = new Set([...Object.keys(entry.oldValues ?? {}), ...Object.keys(entry.newValues ?? {})])
  return [...keys]
    .map((key) => ({ key, before: entry.oldValues?.[key], after: entry.newValues?.[key] }))
    .filter((c) => entry.operation === 'INSERT' || JSON.stringify(c.before) !== JSON.stringify(c.after))
}

function fieldLabel(key) {
  return FIELDS[key] ?? key.replaceAll('_', ' ')
}

function pretty(value) {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (typeof value === 'string' && VALUES[value]) return VALUES[value]
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return formatTime(value)
  return show(value)
}

// Resumen en una línea: lo que cambió (o lo principal de un alta), sin abrir el detalle
function summary(entry) {
  const list = changes(entry).filter((c) => !NOISE.has(c.key) && !c.key.endsWith('_id'))
  const known = list.filter((c) => FIELDS[c.key])
  const picked = (known.length ? known : list).slice(0, 2)
  return picked.map((c) => ({
    label: fieldLabel(c.key),
    before: entry.operation === 'UPDATE' ? pretty(c.before) : null,
    after: pretty(c.after),
  }))
}

// Filas con un encabezado por día
const rows = computed(() => {
  const out = []
  let lastDay = null
  for (const entry of entries.value) {
    const day = new Date(entry.loggedAt).toLocaleDateString('es-GT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    if (day !== lastDay) {
      out.push({ day, key: `d-${day}` })
      lastDay = day
    }
    out.push({ entry, key: entry.id })
  }
  return out
})

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
}

function show(value) {
  if (value === null || value === undefined) return '—'
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

function formatDate(iso) {
  return new Date(iso).toLocaleString('es-GT', { dateStyle: 'short', timeStyle: 'medium', hour12: false })
}
</script>

<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h1>Bitácora</h1>
        <p class="page-sub">Toda operación que mueve dinero, con usuario, fecha y valores anteriores y nuevos. No se borra.</p>
      </div>
    </header>

    <p v-if="!AUDIT_CONNECTED" class="notice notice-warn">
      Vista previa con datos de ejemplo: la base ya registra la auditoría, pero el backend todavía no la publica.
    </p>

    <div class="toolbar">
      <select v-model="filters.tableName" class="input" aria-label="Registro">
        <option value="">Todos los registros</option>
        <option v-for="(label, key) in TABLES" :key="key" :value="key">{{ label }}</option>
      </select>
      <select v-model="filters.operation" class="input" aria-label="Operación">
        <option value="">Altas y cambios</option>
        <option v-for="(label, key) in OPERATIONS" :key="key" :value="key">{{ label }}</option>
      </select>
      <label class="date">
        Desde
        <input v-model="filters.from" class="input" type="date" />
      </label>
      <label class="date">
        Hasta
        <input v-model="filters.to" class="input" type="date" />
      </label>
    </div>

    <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>
    <p v-else-if="loading && !entries.length" class="empty-state">Cargando bitácora…</p>
    <p v-else-if="!entries.length" class="empty-state">No hay registros con estos filtros.</p>

    <div v-else class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Hora</th>
            <th>Usuario</th>
            <th>Operación</th>
            <th>Registro</th>
            <th>Qué cambió</th>
            <th><span class="sr-only">Detalle</span></th>
          </tr>
        </thead>
        <tbody>
          <template v-for="row in rows" :key="row.key">
            <tr v-if="row.day" class="day-row">
              <td colspan="6">{{ row.day }}</td>
            </tr>
            <template v-else>
            <tr :class="['entry', row.entry.operation]">
              <td class="nowrap time">{{ formatTime(row.entry.loggedAt) }}</td>
              <td>
                {{ row.entry.userName ?? 'Sistema' }}
                <span class="sub">{{ row.entry.userRole ?? 'Proceso automático' }}</span>
              </td>
              <td>
                <span class="tag" :class="row.entry.operation === 'INSERT' ? 'tag-info' : 'tag-warn'">
                  {{ OPERATIONS[row.entry.operation] }}
                </span>
              </td>
              <td class="nowrap">
                <strong>{{ TABLES[row.entry.tableName] ?? row.entry.tableName }}</strong>
                <span class="rec">#{{ row.entry.recordId }}</span>
              </td>
              <td class="what">
                <span v-for="c in summary(row.entry)" :key="c.label" class="change">
                  <b>{{ c.label }}</b>
                  <template v-if="c.before !== null"><span class="before">{{ c.before }}</span><span class="arrow" aria-label="pasó a">→</span></template>
                  <span class="after">{{ c.after }}</span>
                </span>
              </td>
              <td class="actions">
                <button
                  type="button"
                  class="text-btn"
                  :aria-expanded="expanded.has(row.entry.id)"
                  @click="toggle(row.entry.id)"
                >
                  {{ expanded.has(row.entry.id) ? 'Ocultar' : 'Ver valores' }}
                </button>
              </td>
            </tr>
            <tr v-if="expanded.has(row.entry.id)" class="detail">
              <td colspan="6">
                <table class="diff">
                  <thead>
                    <tr>
                      <th>Campo</th>
                      <th v-if="row.entry.operation === 'UPDATE'">Antes</th>
                      <th>{{ row.entry.operation === 'UPDATE' ? 'Después' : 'Valor' }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="c in changes(row.entry)" :key="c.key">
                      <td class="field-name">{{ fieldLabel(c.key) }}</td>
                      <td v-if="row.entry.operation === 'UPDATE'" class="before">{{ pretty(c.before) }}</td>
                      <td class="after">{{ pretty(c.after) }}</td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
            </template>
          </template>
        </tbody>
      </table>
    </div>

    <AppPagination
      :page="pageInfo.page"
      :total-pages="pageInfo.totalPages"
      :total-elements="pageInfo.totalElements"
      label="registros"
      singular="registro"
      @change="changePage"
    />
  </section>
</template>

<style scoped>
.date {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--ink-2);
  font-size: 14px;
  font-weight: 600;
}

.nowrap {
  white-space: nowrap;
}

.sub {
  display: block;
  color: var(--ink-2);
  font-size: 12px;
}

.actions {
  text-align: right;
}

.detail td {
  background: var(--bg);
}

.diff {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.diff th {
  padding: 6px 10px;
  color: var(--ink-2);
  font-weight: 600;
  text-align: left;
}

.diff td {
  padding: 6px 10px;
  border-top: 1px solid var(--line);
  background: none !important;
  word-break: break-word;
}

.field-name {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--ink-2);
}

.before {
  color: var(--danger);
}

.after {
  color: var(--ok);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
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

.entry td:first-child {
  box-shadow: inset 3px 0 0 var(--info, #6b8cff);
}

.entry.UPDATE td:first-child {
  box-shadow: inset 3px 0 0 var(--alert);
}

.time {
  font-variant-numeric: tabular-nums;
}

.rec {
  margin-left: 6px;
  color: var(--ink-2);
  font-size: 13px;
}

.what {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.change {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 8px;
  background: var(--surface-2);
  font-size: 13px;
}

.change b {
  color: var(--ink-2);
  font-weight: 600;
}

.change .before {
  color: var(--ink-2);
  text-decoration: line-through;
}

.change .arrow {
  color: var(--ink-2);
}

.change .after {
  font-weight: 700;
}
</style>
