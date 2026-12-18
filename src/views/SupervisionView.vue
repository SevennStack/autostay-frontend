<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import {
  HOUSEKEEPING_CONNECTED,
  assignTask,
  getBranchCleaningTasks,
  getFaultReports,
  getHousekeepers,
  updateFaultStatus,
} from '@/api/housekeeping'
import { errorCode } from '@/api/http'
import { formatClock, formatMinutes, minutesSince } from '@/utils/time'
import { useHousekeepingSocket } from '@/composables/useHousekeepingSocket'

const TASK_STATUS = {
  PENDING: { label: 'En cola', tag: 'tag-warn' },
  ASSIGNED: { label: 'Asignada', tag: 'tag-info' },
  IN_PROGRESS: { label: 'Limpiando', tag: 'tag-warn' },
  COMPLETED: { label: 'Lista', tag: 'tag-ok' },
}
const FAULT_STATUS = {
  OPEN: { label: 'Abierta', tag: 'tag-danger' },
  IN_REPAIR: { label: 'En reparación', tag: 'tag-warn' },
  RESOLVED: { label: 'Resuelta', tag: 'tag-ok' },
}
const PRIORITY = { LOW: 'Baja', MEDIUM: 'Media', HIGH: 'Alta' }
const ERRORS = {
  cleaning_task_already_completed: 'Esa limpieza ya terminó; no se puede reasignar.',
  housekeeper_not_found: 'Esa camarera ya no está activa.',
  invalid_fault_status: 'La falla ya cambió de estado. La lista se actualizó.',
  network_error: 'No hay conexión con el servidor.',
}

const tab = ref('cleaning')
const tasks = ref([])
const housekeepers = ref([])
const faults = ref([])
const loading = ref(true)
const message = ref({ type: '', text: '' })
const now = ref(Date.now())
const resolving = ref(null)
const resolutionNotes = ref('')
const working = ref(false)

const open = computed(() =>
  tasks.value
    .filter((t) => t.status !== 'COMPLETED')
    // las que nadie tiene van primero; después, la más antigua
    .sort((a, b) => (b.status === 'PENDING') - (a.status === 'PENDING') || a.createdAt.localeCompare(b.createdAt)),
)
const done = computed(() => tasks.value.filter((t) => t.status === 'COMPLETED'))
const average = computed(() =>
  done.value.length ? done.value.reduce((sum, t) => sum + t.durationMinutes, 0) / done.value.length : 0,
)
function duration(minutes) {
  return minutes < 1 ? 'menos de 1 min' : formatMinutes(minutes)
}

// Cada camarera con lo que tiene ahora y lo que lleva hoy
const staff = computed(() =>
  housekeepers.value
    .map((h) => {
      const mine = tasks.value.filter((t) => t.housekeeperId === h.id || (!t.housekeeperId && t.housekeeperName === h.fullName))
      const finished = mine.filter((t) => t.status === 'COMPLETED')
      const current = mine.find((t) => t.status === 'IN_PROGRESS')
      const assigned = mine.filter((t) => t.status === 'ASSIGNED').length
      return {
        ...h,
        current,
        assigned,
        doneCount: finished.length,
        average: finished.length ? finished.reduce((sum, t) => sum + t.durationMinutes, 0) / finished.length : null,
        state: current ? 'busy' : assigned ? 'assigned' : 'free',
      }
    })
    .sort((a, b) => ({ busy: 0, assigned: 1, free: 2 })[a.state] - ({ busy: 0, assigned: 1, free: 2 })[b.state]),
)

const kpis = computed(() => ({
  queued: open.value.filter((t) => t.status === 'PENDING').length,
  cleaning: open.value.filter((t) => t.status === 'IN_PROGRESS').length,
  done: done.value.length,
  free: staff.value.filter((h) => h.state === 'free').length,
}))

function openLabel(n) {
  return n === 0 ? 'libre' : n === 1 ? '1 abierta' : `${n} abiertas`
}

const openFaults = computed(() => faults.value.filter((f) => f.status !== 'RESOLVED').length)

async function load() {
  try {
    const [taskList, people, faultList] = await Promise.all([getBranchCleaningTasks(), getHousekeepers(), getFaultReports()])
    tasks.value = taskList
    housekeepers.value = people
    faults.value = faultList
  } catch (e) {
    message.value = { type: 'error', text: `No se pudo cargar la limpieza (${errorCode(e)}).` }
  } finally {
    loading.value = false
    now.value = Date.now()
  }
}

let timer = null
// La cola se mueve sola (salidas y limpiezas terminadas); cada aviso vuelve a pedir la lista
const socket = useHousekeepingSocket(() => load())

onMounted(() => {
  load()
  timer = setInterval(() => {
    if (!socket.live.value) load()
  }, 30_000)
})
onBeforeUnmount(() => clearInterval(timer))

function timeText(task) {
  if (task.status === 'PENDING') return `En cola hace ${formatMinutes(minutesSince(task.createdAt, now.value))}; pasa a la próxima camarera libre`
  if (task.status === 'ASSIGNED') return `Asignada hace ${formatMinutes(minutesSince(task.assignedAt, now.value))}`
  return `Limpiando hace ${formatMinutes(minutesSince(task.startedAt, now.value))}`
}

async function assign(task, housekeeperId) {
  if (!housekeeperId || housekeeperId === task.housekeeperId) return
  message.value = { type: '', text: '' }
  try {
    const result = await assignTask(task.id, housekeeperId)
    message.value = { type: 'ok', text: `Habitación ${task.roomNumber} asignada a ${result.housekeeperName}.` }
  } catch (e) {
    const code = errorCode(e)
    message.value = { type: 'error', text: ERRORS[code] ?? `No se pudo asignar (${code}).` }
  } finally {
    load()
  }
}

async function changeFault(fault, status) {
  working.value = true
  message.value = { type: '', text: '' }
  try {
    await updateFaultStatus(fault.id, status, status === 'RESOLVED' ? resolutionNotes.value.trim() || null : null)
    message.value = {
      type: 'ok',
      text:
        status === 'RESOLVED'
          ? `Falla de la habitación ${fault.roomNumber} resuelta. La habitación vuelve a venta.`
          : `La falla de la habitación ${fault.roomNumber} pasó a reparación.`,
    }
    resolving.value = null
  } catch (e) {
    const code = errorCode(e)
    message.value = { type: 'error', text: ERRORS[code] ?? `No se pudo actualizar la falla (${code}).` }
  } finally {
    working.value = false
    load()
  }
}

function startResolve(fault) {
  resolving.value = fault
  resolutionNotes.value = ''
}

function formatDate(iso) {
  return new Date(iso).toLocaleString('es-GT', { dateStyle: 'short', timeStyle: 'short', hour12: false })
}
</script>

<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h1>Limpieza</h1>
        <p class="page-sub">
          Cada salida entra a la cola y se asigna sola a la camarera que queda libre. Puedes reasignar si hace falta.
          <span v-if="socket.live.value" class="tag tag-ok">En vivo</span>
        </p>
      </div>
      <button type="button" class="btn btn-secondary" @click="load">Actualizar</button>
    </header>

    <div v-if="!loading" class="kpis">
      <div class="kpi" :class="{ warn: kpis.queued }">
        <span>En cola</span>
        <strong>{{ kpis.queued }}</strong>
        <small>{{ kpis.queued ? 'esperando camarera libre' : 'nada esperando' }}</small>
      </div>
      <div class="kpi">
        <span>Limpiando ahora</span>
        <strong>{{ kpis.cleaning }}</strong>
      </div>
      <div class="kpi">
        <span>Terminadas hoy</span>
        <strong>{{ kpis.done }}</strong>
      </div>
      <div class="kpi">
        <span>Tiempo promedio</span>
        <strong>{{ done.length ? duration(average) : '—' }}</strong>
      </div>
      <div class="kpi">
        <span>Camareras libres</span>
        <strong>{{ kpis.free }} <small>de {{ staff.length }}</small></strong>
      </div>
    </div>

    <p v-if="!HOUSEKEEPING_CONNECTED" class="notice notice-warn">
      Vista previa con datos de ejemplo: el backend todavía no publica las tareas de limpieza ni las fallas.
    </p>

    <nav class="tab-bar" aria-label="Secciones">
      <button type="button" :class="{ active: tab === 'cleaning' }" @click="tab = 'cleaning'">
        Limpiezas <span v-if="open.length" class="tag">{{ open.length }}</span>
      </button>
      <button type="button" :class="{ active: tab === 'faults' }" @click="tab = 'faults'">
        Fallas <span v-if="openFaults" class="tag tag-danger">{{ openFaults }}</span>
      </button>
    </nav>

    <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
      {{ message.text }}
    </p>

    <p v-if="loading" class="empty-state">Cargando…</p>

    <!-- Limpiezas -->
    <div v-else-if="tab === 'cleaning'" class="sup-layout">
      <div class="sup-main">
      <p v-if="!open.length" class="empty-state">No hay habitaciones esperando limpieza.</p>
      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Habitación</th>
              <th>Estado</th>
              <th>Tiempo</th>
              <th>Camarera</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="task in open" :key="task.id">
              <td>
                <strong>{{ task.roomNumber }}</strong>
                <span class="sub">{{ task.roomType }}</span>
              </td>
              <td><span class="tag" :class="TASK_STATUS[task.status].tag">{{ TASK_STATUS[task.status].label }}</span></td>
              <td :class="{ late: task.status === 'PENDING' }">{{ timeText(task) }}</td>
              <td>
                <select
                  class="input assignee"
                  :value="task.housekeeperId ?? ''"
                  :aria-label="`Camarera de la habitación ${task.roomNumber}`"
                  :disabled="task.status === 'IN_PROGRESS'"
                  @change="assign(task, Number($event.target.value))"
                >
                  <option value="" disabled>Elegir camarera</option>
                  <option v-for="h in housekeepers" :key="h.id" :value="h.id">
                    {{ h.fullName }} ({{ openLabel(h.openTasks) }})
                  </option>
                </select>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <section v-if="done.length" class="done">
        <h2>Terminadas hoy</h2>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Habitación</th>
                <th>Camarera</th>
                <th>Terminó</th>
                <th class="num">Duración</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="task in done" :key="task.id">
                <td>{{ task.roomNumber }} <span class="sub">{{ task.roomType }}</span></td>
                <td>{{ task.housekeeperName }}</td>
                <td>{{ formatClock(task.completedAt) }}</td>
                <td class="num">{{ duration(task.durationMinutes) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      </div>

      <aside class="panel staff">
        <h2>Camareras</h2>
        <p v-if="!staff.length" class="muted">No hay camareras activas en la sucursal.</p>
        <ul v-else>
          <li v-for="h in staff" :key="h.id" :class="h.state">
            <span class="avatar" aria-hidden="true">{{ h.fullName.charAt(0) }}</span>
            <div class="who">
              <strong>{{ h.fullName }}</strong>
              <span v-if="h.current" class="now">Limpiando la {{ h.current.roomNumber }}, {{ duration(minutesSince(h.current.startedAt, now)) }}</span>
              <span v-else-if="h.assigned" class="now">{{ h.assigned }} por empezar</span>
              <span v-else class="now">Libre</span>
            </div>
            <div class="today">
              <strong>{{ h.doneCount }}</strong>
              <small>{{ h.average !== null ? duration(h.average) : 'hoy' }}</small>
            </div>
          </li>
        </ul>
        <p class="muted small">El número de la derecha son las limpiezas de hoy y su tiempo promedio.</p>
      </aside>
    </div>

    <!-- Fallas -->
    <template v-else>
      <p v-if="!faults.length" class="empty-state">No hay fallas reportadas.</p>
      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Habitación</th>
              <th>Falla</th>
              <th>Prioridad</th>
              <th>Reportó</th>
              <th>Estado</th>
              <th><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="f in faults" :key="f.id">
              <td><strong>{{ f.roomNumber }}</strong></td>
              <td class="wrap">{{ f.description }}</td>
              <td :class="{ high: f.priority === 'HIGH' }">{{ PRIORITY[f.priority] }}</td>
              <td>
                {{ f.reportedByName }}
                <span class="sub">{{ formatDate(f.reportedAt) }}</span>
              </td>
              <td><span class="tag" :class="FAULT_STATUS[f.status].tag">{{ FAULT_STATUS[f.status].label }}</span></td>
              <td class="actions">
                <button
                  v-if="f.status === 'OPEN'"
                  type="button"
                  class="text-btn"
                  :disabled="working"
                  @click="changeFault(f, 'IN_REPAIR')"
                >
                  En reparación
                </button>
                <button v-if="f.status !== 'RESOLVED'" type="button" class="text-btn" @click="startResolve(f)">
                  Resuelta
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <AppDialog
      :open="Boolean(resolving)"
      :title="resolving ? `Resolver la falla de la ${resolving.roomNumber}` : ''"
      @close="resolving = null"
    >
      <form v-if="resolving" class="resolve" @submit.prevent="changeFault(resolving, 'RESOLVED')">
        <p class="muted">“{{ resolving.description }}”. Al resolverla, la habitación vuelve a Libre.</p>
        <div class="field">
          <label for="resolution">Qué se hizo (opcional)</label>
          <input id="resolution" v-model="resolutionNotes" class="input" maxlength="500" />
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" @click="resolving = null">Cancelar</button>
          <button type="submit" class="btn btn-primary" :disabled="working">Marcar resuelta</button>
        </div>
      </form>
    </AppDialog>
  </section>
</template>

<style scoped>
.page-head .btn {
  height: 44px;
}

.tab-bar .tag {
  margin-left: 6px;
}

.table td {
  white-space: nowrap;
}

.table td.wrap {
  min-width: 220px;
  white-space: normal;
}

.sub {
  display: block;
  color: var(--ink-2);
  font-size: 12px;
}

.late {
  color: var(--alert);
  font-weight: 700;
}

.high {
  color: var(--danger);
  font-weight: 700;
}

.assignee {
  width: 240px;
  height: 40px;
  font-size: 14px;
}

.actions {
  text-align: right;
}

.actions .text-btn + .text-btn {
  margin-left: 14px;
}

.done h2 {
  margin-bottom: 10px;
  font-size: 18px;
}

.resolve {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.resolve p {
  margin: 0;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
.kpis {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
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
  border-color: color-mix(in srgb, var(--alert) 50%, var(--line));
}

.sup-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 20px;
  align-items: start;
}

.sup-main {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.assignee {
  min-width: 260px;
}

.staff {
  position: sticky;
  top: 90px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.staff h2 {
  margin: 0;
  font-size: 18px;
}

.staff p {
  margin: 0;
}

.staff ul {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.staff li {
  display: grid;
  grid-template-columns: 38px 1fr auto;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}

.staff li:last-child {
  border-bottom: none;
}

.staff .avatar {
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
  border: 2px solid var(--ok);
  border-radius: 50%;
  background: var(--bg);
  font-weight: 800;
}

.staff li.busy .avatar {
  border-color: var(--estado-limpieza);
}

.staff li.assigned .avatar {
  border-color: var(--alert);
}

.staff .who {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.staff .now {
  color: var(--ink-2);
  font-size: 13px;
}

.staff li.free .now {
  color: var(--ok);
  font-weight: 600;
}

.staff .today {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.staff .today strong {
  font-size: 20px;
}

.staff .today small {
  color: var(--ink-2);
  font-size: 12px;
}

.small {
  font-size: 12px;
}

@media (max-width: 1100px) {
  .sup-layout {
    grid-template-columns: 1fr;
  }

  .staff {
    position: static;
  }
}

@media (max-width: 760px) {
  .kpis {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
