<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { HOUSEKEEPING_CONNECTED, getBranchRooms, getMyFaultReports, reportFault } from '@/api/housekeeping'
import { errorCode } from '@/api/http'

const PRIORITIES = [
  { id: 'LOW', label: 'Baja', hint: 'Puede esperar' },
  { id: 'MEDIUM', label: 'Media', hint: 'Arreglar hoy' },
  { id: 'HIGH', label: 'Alta', hint: 'No se puede usar' },
]

// Fallas frecuentes: un toque llena la descripción
const COMMON = ['Regadera sin agua caliente', 'Aire acondicionado no enfría', 'TV o control no funciona', 'Jacuzzi sin presión', 'Foco fundido', 'Cerradura o puerta dañada', 'Fuga de agua', 'Olor a humedad']

const STATUS = {
  OPEN: { label: 'Abierta', tag: 'tag-danger' },
  IN_REPAIR: { label: 'En reparación', tag: 'tag-warn' },
  RESOLVED: { label: 'Resuelta', tag: 'tag-ok' },
}

const ERRORS = {
  fault_already_open: 'Esa habitación ya tiene una falla abierta.',
  invalid_request: 'Describe la falla.',
  network_error: 'Sin conexión. Revisa la señal e intenta de nuevo.',
}

const route = useRoute()

const rooms = ref([])
const reports = ref([])
const loading = ref(true)
const form = reactive({ roomId: null, priority: 'MEDIUM', description: '' })
const saving = ref(false)
const message = ref({ type: '', text: '' })

onMounted(async () => {
  try {
    const [roomList, reportList] = await Promise.all([getBranchRooms(), getMyFaultReports()])
    rooms.value = roomList
    reports.value = reportList
    // si viene desde una tarea, la habitación ya llega elegida
    const fromTask = Number(route.query.habitacion)
    form.roomId = roomList.some((r) => r.id === fromTask) ? fromTask : null
  } catch (e) {
    message.value = { type: 'error', text: `No se pudo preparar el reporte (${errorCode(e)}).` }
  } finally {
    loading.value = false
  }
})

async function submit() {
  message.value = { type: '', text: '' }
  if (!form.roomId || form.description.trim().length < 5) {
    message.value = { type: 'error', text: 'Elige la habitación y describe la falla.' }
    return
  }
  saving.value = true
  try {
    const fault = await reportFault({ roomId: form.roomId, priority: form.priority, description: form.description.trim() })
    message.value = {
      type: 'ok',
      text:
        fault.roomStatus === 'MAINTENANCE'
          ? `Falla reportada. La habitación ${fault.roomNumber} salió de venta hasta que se repare.`
          : `Falla reportada. La habitación ${fault.roomNumber} saldrá de venta cuando se desocupe.`,
    }
    reports.value = [fault, ...reports.value]
    form.description = ''
    form.roomId = null
  } catch (e) {
    const code = errorCode(e)
    message.value = { type: 'error', text: ERRORS[code] ?? `No se pudo reportar (${code}).` }
  } finally {
    saving.value = false
  }
}

function pickCommon(text) {
  form.description = form.description.trim() ? `${form.description.trim()}. ${text}` : text
}

// Habitaciones agrupadas por tipo, en orden de número
const roomsByType = computed(() => {
  const groups = new Map()
  const sorted = [...rooms.value].sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }))
  for (const room of sorted) {
    if (!groups.has(room.roomType)) groups.set(room.roomType, [])
    groups.get(room.roomType).push(room)
  }
  return [...groups.entries()]
})

const openCount = computed(() => reports.value.filter((r) => r.status !== 'RESOLVED').length)

function formatDate(iso) {
  return new Date(iso).toLocaleString('es-GT', { dateStyle: 'short', timeStyle: 'short', hour12: false })
}
</script>

<template>
  <section class="page faults">
    <header class="page-head">
      <div>
        <h1>Reportar falla</h1>
        <p class="page-sub">La habitación sale de venta hasta que mantenimiento la repare.</p>
      </div>
    </header>

    <p v-if="!HOUSEKEEPING_CONNECTED" class="notice notice-warn">
      Vista previa con datos de ejemplo: el backend todavía no publica el reporte de fallas.
    </p>

    <p v-if="loading" class="empty-state">Cargando…</p>

    <div v-else class="fault-layout">
      <form class="panel fault-form" novalidate @submit.prevent="submit">
        <fieldset class="field">
          <legend>¿En qué habitación?</legend>
          <div v-for="[type, list] in roomsByType" :key="type" class="room-group">
            <span class="group-name">{{ type }}</span>
            <div class="room-grid">
              <label v-for="room in list" :key="room.id" class="room-pick" :class="{ active: form.roomId === room.id }">
                <input v-model="form.roomId" type="radio" :value="room.id" />
                {{ room.number }}
              </label>
            </div>
          </div>
        </fieldset>

        <fieldset class="field">
          <legend>¿Qué tan urgente?</legend>
          <div class="prio">
            <label v-for="p in PRIORITIES" :key="p.id" :class="[p.id, { active: form.priority === p.id }]">
              <input v-model="form.priority" type="radio" :value="p.id" />
              <strong>{{ p.label }}</strong>
              <small>{{ p.hint }}</small>
            </label>
          </div>
        </fieldset>

        <div class="field">
          <label for="fault-description">¿Qué está mal?</label>
          <div class="common" role="group" aria-label="Fallas frecuentes">
            <button v-for="c in COMMON" :key="c" type="button" class="chip" @click="pickCommon(c)">{{ c }}</button>
          </div>
          <textarea
            id="fault-description"
            v-model="form.description"
            class="input textarea"
            rows="3"
            maxlength="500"
            placeholder="Toca una falla frecuente o escríbela. Ej.: la regadera gotea y el piso queda mojado"
          ></textarea>
          <span class="hint">{{ form.description.length }} de 500</span>
        </div>

        <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
          {{ message.text }}
        </p>

        <button type="submit" class="btn btn-primary btn-block big" :disabled="saving">
          {{ saving ? 'Enviando…' : 'Reportar falla' }}
        </button>
      </form>

      <aside class="panel mine">
        <h2>Mis reportes <span class="count">{{ openCount }} sin resolver</span></h2>
        <p v-if="!reports.length" class="muted">Todavía no reportas ninguna falla.</p>
        <ul v-else>
          <li v-for="r in reports" :key="r.id" :class="r.priority">
            <div class="r-top">
              <strong class="r-room">{{ r.roomNumber }}</strong>
              <span class="tag" :class="STATUS[r.status]?.tag">{{ STATUS[r.status]?.label }}</span>
            </div>
            <p>{{ r.description }}</p>
            <span class="muted small">
              {{ formatDate(r.reportedAt) }}, prioridad {{ PRIORITIES.find((p) => p.id === r.priority)?.label.toLowerCase() }}
            </span>
          </li>
        </ul>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.fault-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 420px;
  gap: 24px;
  align-items: start;
}

.fault-form {
  display: flex;
  flex-direction: column;
  gap: 22px;
}

fieldset {
  margin: 0;
  padding: 0;
  border: none;
}

legend,
.field > label {
  margin-bottom: 8px;
  font-size: 15px;
  font-weight: 700;
}

.field {
  display: flex;
  flex-direction: column;
}

.room-group + .room-group {
  margin-top: 10px;
}

.group-name {
  display: block;
  margin-bottom: 6px;
  color: var(--ink-2);
  font-size: 12px;
}

.room-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(64px, 1fr));
  gap: 8px;
}

.room-pick {
  display: grid;
  height: 48px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--bg);
  font-size: 17px;
  font-weight: 800;
  cursor: pointer;
}

.room-pick:hover {
  border-color: var(--crimson);
}

.room-pick.active {
  border-color: var(--crimson);
  background: var(--crimson-soft);
}

.room-pick:focus-within,
.prio label:focus-within {
  box-shadow: 0 0 0 4px var(--crimson-ring);
}

.room-pick input,
.prio input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.prio {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.prio label {
  --tone: var(--ok);
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-top: 3px solid var(--tone);
  border-radius: 12px;
  background: var(--bg);
  cursor: pointer;
}

.prio label.MEDIUM {
  --tone: var(--alert);
}

.prio label.HIGH {
  --tone: var(--danger);
}

.prio label.active {
  border-color: var(--tone);
  background: color-mix(in srgb, var(--tone) 12%, var(--bg));
}

.prio small {
  color: var(--ink-2);
  font-size: 12px;
}

.common {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.chip {
  padding: 7px 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--bg);
  color: var(--ink-2);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.chip:hover {
  border-color: var(--crimson);
  color: var(--ink);
}

.hint {
  margin-top: 4px;
  color: var(--ink-2);
  font-size: 12px;
  text-align: right;
}

.btn.big {
  height: 56px;
  font-size: 17px;
}

.fault-form p {
  margin: 0;
}

.mine {
  position: sticky;
  top: 90px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.mine h2 {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 18px;
}

.count {
  padding: 1px 9px;
  border-radius: 999px;
  background: var(--surface-2);
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 600;
}

.mine > p {
  margin: 0;
}

.mine ul {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: calc(100vh - 260px);
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
  scrollbar-width: thin;
}

.mine li {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-left: 3px solid var(--ok);
  border-radius: 12px;
  background: var(--bg);
}

.mine li.MEDIUM {
  border-left-color: var(--alert);
}

.mine li.HIGH {
  border-left-color: var(--danger);
}

.mine li p {
  margin: 0;
}

.r-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.r-room {
  font-size: 18px;
}

.small {
  font-size: 12px;
}

@media (max-width: 860px) {
  .fault-layout {
    grid-template-columns: 1fr;
  }

  .mine {
    position: static;
  }

  .mine ul {
    max-height: none;
  }
}
</style>
