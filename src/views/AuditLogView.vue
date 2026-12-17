<script setup>
import { onMounted, reactive, ref, watch } from 'vue'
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
            <th>Fecha</th>
            <th>Usuario</th>
            <th>Operación</th>
            <th>Registro</th>
            <th><span class="sr-only">Detalle</span></th>
          </tr>
        </thead>
        <tbody>
          <template v-for="entry in entries" :key="entry.id">
            <tr>
              <td class="nowrap">{{ formatDate(entry.loggedAt) }}</td>
              <td>
                {{ entry.userName ?? 'Sistema' }}
                <span class="sub">{{ entry.userRole ?? 'Proceso automático' }}</span>
              </td>
              <td>
                <span class="tag" :class="entry.operation === 'INSERT' ? 'tag-info' : 'tag-warn'">
                  {{ OPERATIONS[entry.operation] }}
                </span>
              </td>
              <td>{{ TABLES[entry.tableName] ?? entry.tableName }} {{ entry.recordId }}</td>
              <td class="actions">
                <button
                  type="button"
                  class="text-btn"
                  :aria-expanded="expanded.has(entry.id)"
                  @click="toggle(entry.id)"
                >
                  {{ expanded.has(entry.id) ? 'Ocultar' : 'Ver valores' }}
                </button>
              </td>
            </tr>
            <tr v-if="expanded.has(entry.id)" class="detail">
              <td colspan="5">
                <table class="diff">
                  <thead>
                    <tr>
                      <th>Campo</th>
                      <th v-if="entry.operation === 'UPDATE'">Antes</th>
                      <th>{{ entry.operation === 'UPDATE' ? 'Después' : 'Valor' }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="c in changes(entry)" :key="c.key">
                      <td class="field-name">{{ c.key }}</td>
                      <td v-if="entry.operation === 'UPDATE'" class="before">{{ show(c.before) }}</td>
                      <td class="after">{{ show(c.after) }}</td>
                    </tr>
                  </tbody>
                </table>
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
</style>
