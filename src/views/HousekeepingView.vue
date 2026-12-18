<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { HOUSEKEEPING_CONNECTED, completeTask, getMyTasks, startTask } from '@/api/housekeeping'
import { errorCode } from '@/api/http'
import { formatClock, formatMinutes } from '@/utils/time'
import { useHousekeepingSocket } from '@/composables/useHousekeepingSocket'

const ERRORS = {
  cleaning_task_not_assigned: 'Esa tarea ya se había empezado. La lista se actualizó.',
  cleaning_task_not_started: 'Primero marca que empezaste la limpieza.',
  network_error: 'Sin conexión. Revisa la señal e intenta de nuevo.',
}

const router = useRouter()

const tasks = ref([])
const loading = ref(true)
const message = ref({ type: '', text: '' })
const working = ref(null)
const now = ref(Date.now())
const notes = ref({}) // nota opcional por tarea

// Revisión rápida antes de entregar la habitación (guía, no bloquea)
const CHECKLIST = ['Cama tendida y sábanas limpias', 'Baño y ducha limpios', 'Toallas y amenidades repuestas', 'Basura retirada', 'Luces, TV y aire funcionan']
const checked = ref({}) // { [taskId]: Set de índices }

function toggleCheck(taskId, index) {
  const set = new Set(checked.value[taskId] ?? [])
  set.has(index) ? set.delete(index) : set.add(index)
  checked.value = { ...checked.value, [taskId]: set }
}

function checkedCount(taskId) {
  return checked.value[taskId]?.size ?? 0
}

// Cronómetro en vivo mm:ss (o h:mm:ss)
function stopwatch(iso) {
  const secs = Math.max(0, Math.floor((now.value - new Date(iso).getTime()) / 1000))
  const h = Math.floor(secs / 3600)
  const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0')
  const sec = String(secs % 60).padStart(2, '0')
  return h ? `${h}:${m}:${sec}` : `${m}:${sec}`
}

function duration(minutes) {
  return minutes < 1 ? 'menos de 1 min' : formatMinutes(minutes)
}

const current = computed(() => open.value.find((t) => t.status === 'IN_PROGRESS'))
const waiting = computed(() => open.value.filter((t) => t.status === 'ASSIGNED'))

const open = computed(() =>
  tasks.value
    .filter((t) => t.status === 'IN_PROGRESS' || t.status === 'ASSIGNED')
    // la que está en curso va primero
    .sort((a, b) => (b.status === 'IN_PROGRESS') - (a.status === 'IN_PROGRESS')),
)
const done = computed(() => tasks.value.filter((t) => t.status === 'COMPLETED'))
const average = computed(() =>
  done.value.length ? done.value.reduce((sum, t) => sum + t.durationMinutes, 0) / done.value.length : 0,
)

async function load() {
  try {
    tasks.value = await getMyTasks()
  } catch (e) {
    message.value = { type: 'error', text: ERRORS[errorCode(e)] ?? `No se pudieron cargar tus tareas (${errorCode(e)}).` }
  } finally {
    loading.value = false
    now.value = Date.now()
  }
}

// Las tareas nuevas llegan solas: se crean en cada salida y el servidor las asigna
let timer = null
let tick = null
// La cola reparte sola: cuando le toca una habitación a esta camarera, el teléfono vibra
const socket = useHousekeepingSocket(({ assignedHousekeeperId }) => {
  if (assignedHousekeeperId && assignedHousekeeperId === socket.userId.value) {
    navigator.vibrate?.([300, 120, 300])
    message.value = { type: 'ok', text: 'Te llegó una habitación nueva para limpiar.' }
  }
  load()
})

onMounted(() => {
  load()
  // respaldo por si el canal en tiempo real se cae
  timer = setInterval(() => {
    if (!socket.live.value) load()
  }, 30_000)
  tick = setInterval(() => (now.value = Date.now()), 1000)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  clearInterval(tick)
})

async function start(task) {
  working.value = task.id
  message.value = { type: '', text: '' }
  try {
    await startTask(task.id)
  } catch (e) {
    message.value = { type: 'error', text: ERRORS[errorCode(e)] ?? `No se pudo empezar (${errorCode(e)}).` }
  } finally {
    working.value = null
    load()
  }
}

async function finish(task) {
  working.value = task.id
  message.value = { type: '', text: '' }
  try {
    const result = await completeTask(task.id, notes.value[task.id]?.trim() || null)
    message.value = {
      type: 'ok',
      text: `Habitación ${task.roomNumber} lista para venderse. Limpieza de ${duration(result.durationMinutes)}.`,
    }
  } catch (e) {
    message.value = { type: 'error', text: ERRORS[errorCode(e)] ?? `No se pudo confirmar (${errorCode(e)}).` }
  } finally {
    working.value = null
    load()
  }
}
</script>

<template>
  <section class="page housekeeping">
    <header class="page-head">
      <div>
        <h1>Mis tareas</h1>
        <p class="page-sub">Las habitaciones te llegan solas al haber una salida.</p>
      </div>
      <span class="live" :class="{ on: socket.live.value }">
        <i></i>{{ socket.live.value ? 'En línea' : 'Reconectando…' }}
      </span>
    </header>

    <p v-if="!HOUSEKEEPING_CONNECTED" class="notice notice-warn">
      Vista previa con datos de ejemplo: el backend todavía no publica las tareas de limpieza.
    </p>

    <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
      {{ message.text }}
    </p>

    <p v-if="loading" class="empty-state">Cargando tus tareas…</p>

    <div v-else class="hk-layout">
      <div class="main">
        <!-- Limpieza en curso -->
        <article v-if="current" class="task active">
          <div class="task-top">
            <div>
              <span class="kicker">Limpiando ahora</span>
              <p class="room">{{ current.roomNumber }}</p>
              <p class="type">{{ current.roomType }}</p>
            </div>
            <div class="clock">
              <strong>{{ stopwatch(current.startedAt) }}</strong>
              <span>desde las {{ formatClock(current.startedAt) }}</span>
            </div>
          </div>

          <div class="checklist">
            <p class="check-head">
              Antes de entregarla
              <span>{{ checkedCount(current.id) }} de {{ CHECKLIST.length }}</span>
            </p>
            <button
              v-for="(item, i) in CHECKLIST"
              :key="item"
              type="button"
              class="check-item"
              :class="{ ok: checked[current.id]?.has(i) }"
              :aria-pressed="Boolean(checked[current.id]?.has(i))"
              @click="toggleCheck(current.id, i)"
            >
              <span class="box" aria-hidden="true">{{ checked[current.id]?.has(i) ? '✓' : '' }}</span>
              {{ item }}
            </button>
          </div>

          <label class="note">
            <span>Nota para gerencia (opcional)</span>
            <input v-model="notes[current.id]" class="input" maxlength="300" placeholder="Ej.: faltan toallas" />
          </label>

          <button type="button" class="btn btn-primary btn-block big" :disabled="working === current.id" @click="finish(current)">
            {{ working === current.id ? 'Confirmando…' : 'Habitación lista' }}
          </button>
          <button
            type="button"
            class="text-btn fault"
            @click="router.push({ name: 'fallas', query: { habitacion: current.roomId } })"
          >
            Reportar una falla en esta habitación
          </button>
        </article>

        <!-- Por empezar -->
        <section v-if="waiting.length" class="queue">
          <h2>{{ current ? 'Después' : 'Por empezar' }} <span class="count">{{ waiting.length }}</span></h2>
          <article v-for="task in waiting" :key="task.id" class="task waiting">
            <div class="task-top">
              <div>
                <p class="room">{{ task.roomNumber }}</p>
                <p class="type">{{ task.roomType }}</p>
              </div>
              <div class="clock calm">
                <strong>{{ formatClock(task.assignedAt) }}</strong>
                <span>te la asignaron</span>
              </div>
            </div>
            <button
              type="button"
              class="btn btn-block"
              :class="current ? 'btn-secondary' : 'btn-primary big'"
              :disabled="working === task.id"
              @click="start(task)"
            >
              {{ working === task.id ? 'Guardando…' : 'Empezar limpieza' }}
            </button>
          </article>
        </section>

        <!-- Sin pendientes -->
        <div v-if="!open.length" class="all-clear">
          <span class="sparkle" aria-hidden="true">✓</span>
          <h2>Todo limpio</h2>
          <p>No tienes habitaciones pendientes. Cuando haya una salida te llega aquí y el teléfono vibra.</p>
        </div>
      </div>

      <aside class="panel day">
        <h2>Mi día</h2>
        <div class="stats">
          <div>
            <strong>{{ done.length }}</strong>
            <span>{{ done.length === 1 ? 'terminada' : 'terminadas' }}</span>
          </div>
          <div>
            <strong>{{ done.length ? duration(average) : '—' }}</strong>
            <span>promedio</span>
          </div>
          <div>
            <strong>{{ open.length }}</strong>
            <span>pendientes</span>
          </div>
        </div>

        <p v-if="!done.length" class="muted">Aquí verás las habitaciones que vayas terminando hoy.</p>
        <ol v-else class="done-list">
          <li v-for="task in done" :key="task.id">
            <strong>{{ task.roomNumber }}</strong>
            <span class="muted">{{ task.roomType }}</span>
            <span class="when">{{ formatClock(task.completedAt) }}<small>{{ duration(task.durationMinutes) }}</small></span>
          </li>
        </ol>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.live {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 600;
}

.live i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--alert);
}

.live.on i {
  background: var(--ok);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--ok) 20%, transparent);
}

.hk-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 400px;
  gap: 24px;
  align-items: start;
}

.main {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.task {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: var(--surface);
}

.task.active {
  gap: 20px;
  padding: 24px;
  border-color: color-mix(in srgb, var(--estado-limpieza) 60%, var(--line));
  background: linear-gradient(160deg, color-mix(in srgb, var(--estado-limpieza) 9%, var(--surface)), var(--surface) 55%);
}

.task p {
  margin: 0;
}

.task-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.kicker {
  color: var(--estado-limpieza);
  font-size: 13px;
  font-weight: 700;
}

.room {
  font-size: 40px;
  font-weight: 800;
  line-height: 1;
}

.task.active .room {
  margin-top: 4px;
  font-size: 64px;
  letter-spacing: -0.02em;
}

.type {
  margin-top: 6px !important;
  color: var(--ink-2);
}

.clock {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  text-align: right;
}

.clock strong {
  color: var(--estado-limpieza);
  font-size: 40px;
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.clock.calm strong {
  color: var(--ink);
  font-size: 22px;
}

.clock span {
  margin-top: 6px;
  color: var(--ink-2);
  font-size: 13px;
}

.checklist {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.checklist .check-item:nth-child(n) {
  margin: 0;
}

.checklist {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.check-head {
  grid-column: 1 / -1;
  display: flex;
  justify-content: space-between;
  margin-bottom: 4px !important;
  font-weight: 700;
}

.check-head span {
  color: var(--ink-2);
  font-weight: 600;
}

.check-item {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  padding: 8px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--bg);
  color: var(--ink-2);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.check-item.ok {
  border-color: color-mix(in srgb, var(--ok) 50%, var(--line));
  color: var(--ink);
}

.box {
  display: grid;
  flex: none;
  width: 22px;
  height: 22px;
  place-items: center;
  border: 2px solid var(--line);
  border-radius: 6px;
  color: var(--bg);
  font-size: 14px;
  font-weight: 900;
}

.check-item.ok .box {
  border-color: var(--ok);
  background: var(--ok);
}

.check-item:focus-visible {
  outline: none;
  box-shadow: 0 0 0 4px var(--crimson-ring);
}

.note {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
}

.btn.big {
  height: 58px;
  font-size: 18px;
}

.task .btn-secondary {
  height: 48px;
}

.fault {
  align-self: center;
  font-size: 14px;
}

.queue {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 18px;
}

.count {
  padding: 0 9px;
  border-radius: 999px;
  background: var(--surface-2);
  color: var(--ink-2);
  font-size: 14px;
}

.all-clear {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 56px 24px;
  border: 1px dashed var(--line);
  border-radius: 18px;
  text-align: center;
}

.all-clear p {
  max-width: 380px;
  margin: 0;
  color: var(--ink-2);
}

.sparkle {
  display: grid;
  width: 64px;
  height: 64px;
  margin-bottom: 6px;
  place-items: center;
  border-radius: 50%;
  background: color-mix(in srgb, var(--ok) 16%, transparent);
  color: var(--ok);
  font-size: 30px;
  font-weight: 900;
}

.day {
  position: sticky;
  top: 90px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.day p {
  margin: 0;
}

.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.stats div {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 10px;
  border-radius: 12px;
  background: var(--surface-2);
  text-align: center;
}

.stats strong {
  font-size: 20px;
  font-weight: 800;
  line-height: 1.2;
}

.stats span {
  color: var(--ink-2);
  font-size: 12px;
}

.done-list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.done-list li {
  display: grid;
  grid-template-columns: 44px 1fr auto;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}

.done-list li:last-child {
  border-bottom: none;
}

.done-list strong {
  font-size: 18px;
}

.when {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  font-weight: 600;
}

.when small {
  color: var(--ink-2);
  font-weight: 500;
}

@media (max-width: 860px) {
  .hk-layout {
    grid-template-columns: 1fr;
  }

  .day {
    position: static;
  }

  .checklist {
    grid-template-columns: 1fr;
  }

  .task.active .room {
    font-size: 52px;
  }

  .clock strong {
    font-size: 32px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .live.on i {
    box-shadow: none;
  }
}
</style>
