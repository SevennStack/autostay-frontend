<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { HOUSEKEEPING_CONNECTED, getBranchRooms, getMyFaultReports, reportFault } from '@/api/housekeeping'
import { errorCode } from '@/api/http'

const PRIORITIES = [
  { id: 'LOW', label: 'Baja' },
  { id: 'MEDIUM', label: 'Media' },
  { id: 'HIGH', label: 'Alta' },
]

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

    <form v-else class="panel fault-form" novalidate @submit.prevent="submit">
      <div class="field">
        <label for="fault-room">Habitación</label>
        <select id="fault-room" v-model="form.roomId" class="input">
          <option :value="null" disabled>Elige una habitación</option>
          <option v-for="room in rooms" :key="room.id" :value="room.id">{{ room.number }}, {{ room.roomType }}</option>
        </select>
      </div>

      <fieldset class="field">
        <legend>Prioridad</legend>
        <div class="choices">
          <label v-for="p in PRIORITIES" :key="p.id" :class="{ active: form.priority === p.id }">
            <input v-model="form.priority" type="radio" :value="p.id" />
            {{ p.label }}
          </label>
        </div>
      </fieldset>

      <div class="field">
        <label for="fault-description">¿Qué está mal?</label>
        <textarea
          id="fault-description"
          v-model="form.description"
          class="input textarea"
          rows="4"
          maxlength="500"
          placeholder="Ej.: la regadera gotea y el piso queda mojado"
        ></textarea>
      </div>

      <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
        {{ message.text }}
      </p>

      <button type="submit" class="btn btn-primary btn-block" :disabled="saving">
        {{ saving ? 'Enviando…' : 'Reportar falla' }}
      </button>
    </form>

    <section v-if="reports.length" class="mine">
      <h2>Mis reportes</h2>
      <ul>
        <li v-for="r in reports" :key="r.id">
          <div>
            <strong>{{ r.roomNumber }}</strong> {{ r.description }}
            <span class="muted">{{ formatDate(r.reportedAt) }}, prioridad {{ PRIORITIES.find((p) => p.id === r.priority)?.label.toLowerCase() }}</span>
          </div>
          <span class="tag" :class="STATUS[r.status]?.tag">{{ STATUS[r.status]?.label }}</span>
        </li>
      </ul>
    </section>
  </section>
</template>

<style scoped>
.faults {
  max-width: 560px;
}

.fault-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.fault-form p {
  margin: 0;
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

.textarea {
  height: auto;
  padding: 12px 14px;
  resize: vertical;
}

.fault-form .btn {
  height: 56px;
  font-size: 17px;
}

.mine h2 {
  margin-bottom: 8px;
  font-size: 18px;
}

.mine ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.mine li {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid var(--line);
}

.mine .muted {
  display: block;
  font-size: 13px;
}
</style>
