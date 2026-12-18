<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { getAdminStaffShifts, updateStaffShiftTimes } from '@/api/staffShifts'
import { errorCode } from '@/api/http'
import { shiftLabel, shortTime } from '@/config/shifts'

const ERRORS = {
  staff_shift_overlap: 'Ese horario se cruza con otro turno.',
  staff_shift_not_found: 'El turno ya no existe. Recarga la página.',
  invalid_request: 'El inicio y el fin no pueden ser iguales.',
  network_error: 'No hay conexión con el servidor.',
}

// Color de cada turno en la barra del día
const SHIFT_COLORS = { MORNING: 'var(--alert)', AFTERNOON: 'var(--coral)', NIGHT: 'var(--estado-reservada)' }

const shifts = ref([])
const drafts = reactive({}) // id → { startTime, endTime } en HH:mm
const loading = ref(true)
const saving = ref(null) // id del turno que se guarda
const message = ref({ type: '', text: '' })

function show(list) {
  shifts.value = list
  for (const shift of list) {
    drafts[shift.id] = { startTime: shortTime(shift.startTime), endTime: shortTime(shift.endTime) }
  }
}

onMounted(async () => {
  try {
    show(await getAdminStaffShifts())
  } catch (error) {
    notify('error', ERRORS[errorCode(error)] ?? `No se pudieron cargar los turnos (${errorCode(error)}).`)
  } finally {
    loading.value = false
  }
})

function notify(type, text) {
  message.value = { type, text }
}

function changed(shift) {
  const draft = drafts[shift.id]
  return draft.startTime !== shortTime(shift.startTime) || draft.endTime !== shortTime(shift.endTime)
}

function reset(shift) {
  drafts[shift.id] = { startTime: shortTime(shift.startTime), endTime: shortTime(shift.endTime) }
}

async function save(shift) {
  const draft = drafts[shift.id]
  if (!draft.startTime || !draft.endTime) {
    notify('error', 'Escribe la hora de inicio y la de fin.')
    return
  }
  saving.value = shift.id
  try {
    show(await updateStaffShiftTimes(shift.id, { ...draft }))
    notify('ok', `El turno ${shiftLabel(shift.name).toLowerCase()} ahora es de ${draft.startTime} a ${draft.endTime}.`)
  } catch (error) {
    notify('error', ERRORS[errorCode(error)] ?? `No se pudo guardar (${errorCode(error)}).`)
  } finally {
    saving.value = null
  }
}

const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

function formatSpan(span) {
  const hours = Math.floor(span / 60)
  const rest = span % 60
  return rest ? `${hours} h ${rest} min` : `${hours} h`
}

const duration = (shift) => formatSpan((minutes(shift.endTime) - minutes(shift.startTime) + 1440) % 1440)

const crossesMidnight = (shift) => minutes(shift.endTime) < minutes(shift.startTime)

// Tramos de la barra de 24 horas; un turno que cruza la medianoche se dibuja en dos partes
const bars = computed(() =>
  shifts.value.flatMap((shift) => {
    const from = minutes(shift.startTime)
    const to = minutes(shift.endTime)
    const parts = from < to ? [[from, to]] : [[from, 1440], [0, to]]
    return parts
      .filter(([start, end]) => end > start)
      .map(([start, end], index) => ({
        key: `${shift.id}-${index}`,
        label: shiftLabel(shift.name),
        left: `${(start / 1440) * 100}%`,
        width: `${((end - start) / 1440) * 100}%`,
        color: SHIFT_COLORS[shift.name] ?? 'var(--crimson)',
      }))
  }),
)

// Minutos del día que ningún turno cubre
const uncovered = computed(() => {
  const covered = new Array(1440).fill(false)
  for (const shift of shifts.value) {
    const from = minutes(shift.startTime)
    const span = (minutes(shift.endTime) - from + 1440) % 1440
    for (let m = 0; m < span; m++) covered[(from + m) % 1440] = true
  }
  return covered.filter((value) => !value).length
})
</script>

<template>
  <section class="page shifts">
    <header class="page-head">
      <div>
        <h1>Turnos</h1>
        <p class="page-sub">Horario de los turnos del personal. Cada cierre de caja corresponde a un turno.</p>
      </div>
    </header>

    <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
      {{ message.text }}
    </p>

    <p v-if="loading" class="empty-state">Cargando turnos…</p>

    <template v-else-if="shifts.length">
      <div class="panel day">
        <div class="day-bar" role="img" aria-label="Turnos a lo largo del día">
          <span
            v-for="bar in bars"
            :key="bar.key"
            class="day-segment"
            :style="{ left: bar.left, width: bar.width, background: bar.color }"
            :title="bar.label"
          ></span>
        </div>
        <div class="day-hours" aria-hidden="true">
          <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span>
        </div>
        <p v-if="uncovered" class="notice notice-warn">
          Hay {{ formatSpan(uncovered) }} del día sin ningún turno.
        </p>
      </div>

      <div class="cards">
        <article v-for="shift in shifts" :key="shift.id" class="panel card">
          <header class="card-head">
            <span class="dot" :style="{ background: SHIFT_COLORS[shift.name] }" aria-hidden="true"></span>
            <h2>{{ shiftLabel(shift.name) }}</h2>
            <span class="tag">{{ shift.assignedStaff }} {{ shift.assignedStaff === 1 ? 'persona' : 'personas' }}</span>
          </header>

          <form class="times" @submit.prevent="save(shift)">
            <div class="field">
              <label :for="`shift-start-${shift.id}`">Inicio</label>
              <input :id="`shift-start-${shift.id}`" v-model="drafts[shift.id].startTime" class="input" type="time" step="60" required />
            </div>
            <div class="field">
              <label :for="`shift-end-${shift.id}`">Fin</label>
              <input :id="`shift-end-${shift.id}`" v-model="drafts[shift.id].endTime" class="input" type="time" step="60" required />
            </div>

            <p class="muted summary">
              {{ duration(shift) }}<template v-if="crossesMidnight(shift)">, termina al día siguiente</template>
            </p>

            <div class="card-actions">
              <button v-if="changed(shift)" type="button" class="btn btn-secondary" @click="reset(shift)">Deshacer</button>
              <button type="submit" class="btn btn-primary" :disabled="!changed(shift) || saving === shift.id">
                {{ saving === shift.id ? 'Guardando…' : 'Guardar' }}
              </button>
            </div>
          </form>
        </article>
      </div>

      <p class="notice notice-warn">
        Cambiar un horario no cambia quién está asignado a cada turno. Las cajas abiertas o cerradas conservan su turno,
        pero muestran el horario nuevo. El turno de cada persona se elige en Usuarios.
      </p>
    </template>

    <p v-else class="empty-state">No hay turnos configurados.</p>
  </section>
</template>

<style scoped>
.day {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.day-bar {
  position: relative;
  height: 18px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
}

.day-segment {
  position: absolute;
  top: 0;
  bottom: 0;
  opacity: 0.85;
}

.day-hours {
  display: flex;
  justify-content: space-between;
  color: var(--ink-2);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.day .notice {
  margin: 4px 0 0;
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 16px;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.card-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.card-head h2 {
  flex: 1;
  font-size: 20px;
}

.dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.times {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.summary,
.card-actions {
  grid-column: 1 / -1;
}

.summary {
  margin: 0;
  font-size: 14px;
}

.card-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
