<script setup>
import { computed, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import RoomFormDialog from './RoomFormDialog.vue'
import AdminRoomCard from './AdminRoomCard.vue'
import { endMaintenance, getAdminRooms, setRoomActive, startMaintenance } from '@/api/admin'
import { errorCode } from '@/api/http'

const props = defineProps({
  branch: { type: Object, required: true },
  roomTypes: { type: Array, required: true },
})

const ERRORS = {
  room_in_use: 'No se puede desactivar una habitación ocupada o reservada.',
  room_not_available: 'Solo se puede sacar de servicio una habitación libre.',
  room_not_in_maintenance: 'La habitación ya no está en mantenimiento.',
  network_error: 'No hay conexión con el servidor.',
}

const rooms = ref([])
const loading = ref(true)
const message = ref({ type: '', text: '' })
const typeFilter = ref('ALL')
const showInactive = ref(false)
const search = ref('')

// diálogos
const formOpen = ref(false)
const editing = ref(null)
const action = ref(null) // { kind: 'maintenance' | 'restore' | 'deactivate' | 'activate', room }
const maintenanceNote = ref('')
const noteError = ref('')
const working = ref(false)

async function load() {
  loading.value = true
  try {
    rooms.value = await getAdminRooms(props.branch.id)
  } catch (error) {
    notify('error', ERRORS[errorCode(error)] ?? 'No se pudieron cargar las habitaciones.')
  } finally {
    loading.value = false
  }
}

watch(() => props.branch.id, load, { immediate: true })

const visibleRooms = computed(() =>
  rooms.value
    .filter((room) => showInactive.value || room.active)
    .filter((room) => typeFilter.value === 'ALL' || room.roomTypeId === typeFilter.value)
    .filter((room) => room.number.toLowerCase().includes(search.value.trim().toLowerCase()))
    .sort((a, b) => a.number.localeCompare(b.number, 'es', { numeric: true })),
)

function notify(type, text) {
  message.value = { type, text }
}

function replaceRoom(updated) {
  const index = rooms.value.findIndex((room) => room.id === updated.id)
  if (index >= 0) rooms.value[index] = updated
  else rooms.value.push(updated)
}

function openCreate() {
  editing.value = null
  formOpen.value = true
}

function openEdit(room) {
  editing.value = room
  formOpen.value = true
}

function onSaved(room, wasEdit) {
  replaceRoom(room)
  formOpen.value = false
  notify('ok', wasEdit ? `Habitación ${room.number} actualizada.` : `Habitación ${room.number} creada.`)
}

function onDialogAction(kind, room) {
  formOpen.value = false
  openAction(kind, room)
}

function openAction(kind, room) {
  maintenanceNote.value = ''
  noteError.value = ''
  action.value = { kind, room }
}

const ACTION_TEXT = {
  maintenance: { title: 'Sacar de servicio', confirm: 'Sacar de servicio', done: 'quedó fuera de servicio' },
  restore: { title: 'Devolver a servicio', confirm: 'Devolver a servicio', done: 'volvió a estar libre' },
  deactivate: { title: 'Desactivar habitación', confirm: 'Desactivar', done: 'fue desactivada' },
  activate: { title: 'Activar habitación', confirm: 'Activar', done: 'fue activada' },
}

async function confirmAction() {
  const { kind, room } = action.value
  if (kind === 'maintenance' && !maintenanceNote.value.trim()) {
    noteError.value = 'Describe la falla para que quede registrada.'
    return
  }
  working.value = true
  try {
    const calls = {
      maintenance: () => startMaintenance(room.id, maintenanceNote.value.trim()),
      restore: () => endMaintenance(room.id),
      deactivate: () => setRoomActive(room.id, false),
      activate: () => setRoomActive(room.id, true),
    }
    replaceRoom(await calls[kind]())
    notify('ok', `La habitación ${room.number} ${ACTION_TEXT[kind].done}.`)
  } catch (error) {
    notify('error', ERRORS[errorCode(error)] ?? 'No se pudo completar la acción.')
  } finally {
    working.value = false
    action.value = null
  }
}
</script>

<template>
  <div class="panel-body">
    <div class="toolbar">
      <input v-model="search" class="input search" type="search" placeholder="Buscar por número" aria-label="Buscar por número" />
      <select v-model="typeFilter" class="input type" aria-label="Filtrar por tipo">
        <option value="ALL">Todos los tipos</option>
        <option v-for="type in roomTypes" :key="type.id" :value="type.id">{{ type.name }}</option>
      </select>
      <label class="check">
        <input v-model="showInactive" type="checkbox" />
        Mostrar inactivas
      </label>
      <button type="button" class="btn btn-primary new" @click="openCreate">Nueva habitación</button>
    </div>

    <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
      {{ message.text }}
    </p>

    <p v-if="loading" class="empty">Cargando habitaciones…</p>
    <p v-else-if="!visibleRooms.length" class="empty">No hay habitaciones con estos filtros.</p>

    <div v-else class="grid">
      <AdminRoomCard v-for="room in visibleRooms" :key="room.id" :room="room" @select="openEdit" />
    </div>

    <RoomFormDialog
      :open="formOpen"
      :room="editing"
      :branch="branch"
      :room-types="roomTypes"
      @close="formOpen = false"
      @saved="onSaved"
      @action="onDialogAction"
    />

    <AppDialog
      :open="Boolean(action)"
      :title="action ? `${ACTION_TEXT[action.kind].title} ${action.room.number}` : ''"
      @close="action = null"
    >
      <form v-if="action" class="confirm" novalidate @submit.prevent="confirmAction">
        <template v-if="action.kind === 'maintenance'">
          <p>La habitación no se podrá vender hasta que la devuelvas a servicio.</p>
          <div class="field">
            <label for="maintenance-note">Falla</label>
            <textarea
              id="maintenance-note"
              v-model="maintenanceNote"
              class="input textarea"
              maxlength="200"
              rows="3"
              :aria-invalid="Boolean(noteError)"
            ></textarea>
            <span v-if="noteError" class="field-error">{{ noteError }}</span>
          </div>
        </template>
        <p v-else-if="action.kind === 'restore'">La habitación quedará libre y lista para venderse.</p>
        <p v-else-if="action.kind === 'deactivate'">
          Dejará de aparecer en el tablero y no se podrá vender. Su historial se conserva.
        </p>
        <p v-else>La habitación volverá a aparecer en el tablero.</p>

        <div class="confirm-actions">
          <button type="button" class="btn btn-secondary" @click="action = null">Cancelar</button>
          <button type="submit" class="btn btn-primary" :disabled="working">
            {{ working ? 'Guardando…' : ACTION_TEXT[action.kind].confirm }}
          </button>
        </div>
      </form>
    </AppDialog>
  </div>
</template>

<style scoped>
.panel-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.toolbar .input {
  height: 42px;
}

.search {
  width: 200px;
}

.type {
  width: 180px;
}

.check {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--ink-2);
  font-size: 14px;
  cursor: pointer;
}

.check input {
  width: 16px;
  height: 16px;
  accent-color: var(--crimson);
}

.new {
  height: 42px;
  margin-left: auto;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 14px;
}

.empty {
  margin: 0;
  padding: 28px;
  border: 1px dashed var(--line);
  border-radius: 16px;
  color: var(--ink-2);
}

.confirm {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.confirm p {
  margin: 0;
  color: var(--ink-2);
}

.textarea {
  height: auto;
  padding: 10px 14px;
  resize: vertical;
}

.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

@media (max-width: 720px) {
  .search,
  .type {
    width: 100%;
  }

  .new {
    width: 100%;
    margin-left: 0;
  }
}
</style>
