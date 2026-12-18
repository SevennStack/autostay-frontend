<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { HOUSEKEEPING_CONNECTED, completeTask, getMyTasks, startTask } from '@/api/housekeeping'
import { errorCode } from '@/api/http'
import { formatClock, formatMinutes, minutesSince } from '@/utils/time'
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
})
onBeforeUnmount(() => clearInterval(timer))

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
      text: `Habitación ${task.roomNumber} lista para venderse. Limpieza de ${formatMinutes(result.durationMinutes)}.`,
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
        <p class="page-sub">
          {{ done.length ? `Hoy terminaste ${done.length}, en promedio ${formatMinutes(average)} cada una.` : 'Habitaciones que te tocan limpiar.' }}
        </p>
      </div>
    </header>

    <p v-if="!HOUSEKEEPING_CONNECTED" class="notice notice-warn">
      Vista previa con datos de ejemplo: el backend todavía no publica las tareas de limpieza.
    </p>

    <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
      {{ message.text }}
    </p>

    <p v-if="loading" class="empty-state">Cargando tus tareas…</p>
    <p v-else-if="!open.length" class="empty-state">No tienes habitaciones pendientes. Te llegarán aquí al haber una salida.</p>

    <article v-for="task in open" :key="task.id" class="task" :class="{ active: task.status === 'IN_PROGRESS' }">
      <header>
        <div>
          <p class="room">{{ task.roomNumber }}</p>
          <p class="type">{{ task.roomType }}</p>
        </div>
        <p v-if="task.status === 'IN_PROGRESS'" class="timer">
          <strong>{{ formatMinutes(minutesSince(task.startedAt, now)) }}</strong>
          <span>limpiando desde las {{ formatClock(task.startedAt) }}</span>
        </p>
        <p v-else class="timer waiting">
          <strong>Por empezar</strong>
          <span>asignada a las {{ formatClock(task.assignedAt) }}</span>
        </p>
      </header>

      <template v-if="task.status === 'IN_PROGRESS'">
        <label class="note">
          <span>Nota (opcional)</span>
          <input v-model="notes[task.id]" class="input" maxlength="300" placeholder="Ej.: faltan toallas" />
        </label>
        <button type="button" class="btn btn-primary btn-block" :disabled="working === task.id" @click="finish(task)">
          {{ working === task.id ? 'Confirmando…' : 'Habitación lista' }}
        </button>
      </template>
      <button v-else type="button" class="btn btn-primary btn-block" :disabled="working === task.id" @click="start(task)">
        {{ working === task.id ? 'Guardando…' : 'Empezar limpieza' }}
      </button>

      <button
        type="button"
        class="text-btn fault"
        @click="router.push({ name: 'fallas', query: { habitacion: task.roomId } })"
      >
        Reportar una falla en esta habitación
      </button>
    </article>

    <section v-if="done.length" class="done">
      <h2>Terminadas hoy</h2>
      <ul>
        <li v-for="task in done" :key="task.id">
          <span>{{ task.roomNumber }}, {{ task.roomType }}</span>
          <span class="muted">{{ formatClock(task.completedAt) }}, {{ formatMinutes(task.durationMinutes) }}</span>
        </li>
      </ul>
    </section>
  </section>
</template>

<style scoped>
.housekeeping {
  max-width: 560px;
}

.task {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: var(--surface);
}

.task.active {
  border-color: var(--estado-limpieza);
  box-shadow: inset 4px 0 0 var(--estado-limpieza);
}

.task header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.task p {
  margin: 0;
}

.room {
  font-size: 34px;
  font-weight: 800;
  line-height: 1;
}

.type {
  margin-top: 4px !important;
  color: var(--ink-2);
}

.timer {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  text-align: right;
}

.timer strong {
  color: var(--estado-limpieza);
  font-size: 20px;
  font-variant-numeric: tabular-nums;
}

.timer.waiting strong {
  color: var(--ink);
}

.timer span {
  color: var(--ink-2);
  font-size: 13px;
}

.note {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
}

.task .btn {
  height: 56px;
  font-size: 17px;
}

.fault {
  align-self: center;
  font-size: 14px;
}

.done h2 {
  margin-bottom: 8px;
  font-size: 18px;
}

.done ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.done li {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}
</style>
