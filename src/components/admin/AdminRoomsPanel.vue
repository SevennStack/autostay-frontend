<script setup>
import { computed, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import AppPagination from '@/components/AppPagination.vue'
import RoomFormDialog from './RoomFormDialog.vue'
import AdminRoomCard from './AdminRoomCard.vue'
import { endMaintenance, getAdminRooms, setRoomActive, startMaintenance } from '@/api/admin'
import { errorCode } from '@/api/http'
import { ROOM_STATUS, STATUS_ORDER } from '@/config/rooms'

const props = defineProps({
  branch: { type: Object, required: true },
  roomTypes: { type: Array, required: true },
})

const PAGE_SIZE = 24
const SEARCH_PATTERN = /^[A-Za-z0-9-]{1,10}$/

const ERRORS = {
  room_in_use: 'No se puede desactivar una habitación ocupada, reservada o en limpieza.',
  room_not_available: 'Solo se puede sacar de servicio una habitación libre.',
  room_not_in_maintenance: 'La habitación ya no está en mantenimiento.',
  room_not_found: 'La habitación ya no existe.',
  network_error: 'No hay conexión con el servidor.',
}

const rooms = ref([])
const pageInfo = ref({ page: 0, totalPages: 1, totalElements: 0 })
const page = ref(0)
const loading = ref(true)
const message = ref({ type: '', text: '' })
const typeFilter = ref('')
const statusFilter = ref('')
const showInactive = ref(false)
const search = ref('')
const query = ref('') // búsqueda ya validada que se manda al backend

// diálogos
const formOpen = ref(false)
const editing = ref(null)
const action = ref(null) // { kind: 'maintenance' | 'restore' | 'deactivate' | 'activate', room }
const maintenanceNote = ref('')
const noteError = ref('')
const working = ref(false)

const searchError = computed(() =>
  search.value.trim() && !SEARCH_PATTERN.test(search.value.trim()) ? 'Solo letras, números o guiones.' : '',
)

// Los filtros y la paginación los resuelve el backend
async function load() {
  loading.value = true
  try {
    const result = await getAdminRooms({
      branchId: props.branch.id,
      roomTypeId: typeFilter.value,
      status: statusFilter.value,
      active: showInactive.value ? undefined : true,
      q: query.value,
      page: page.value,
      size: PAGE_SIZE,
    })
    rooms.value = result.content
    pageInfo.value = result
  } catch (error) {
    notify('error', ERRORS[errorCode(error)] ?? `No se pudieron cargar las habitaciones (${errorCode(error)}).`)
  } finally {
    loading.value = false
  }
}

function reloadFromStart() {
  page.value = 0
  load()
}

watch(() => props.branch.id, reloadFromStart, { immediate: true })
watch([typeFilter, statusFilter, showInactive, query], reloadFromStart)

// espera a que el usuario deje de escribir antes de consultar
let searchTimer = null
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    const text = value.trim()
    if (!text || SEARCH_PATTERN.test(text)) query.value = text
  }, 350)
})

function changePage(value) {
  page.value = value
  load()
}

function notify(type, text) {
  message.value = { type, text }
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
  load()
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
    await calls[kind]()
    load()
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
      <input
        v-model="search"
        class="input search"
        type="search"
        maxlength="10"
        placeholder="Número o garaje"
        aria-label="Buscar por número o garaje"
        :aria-invalid="Boolean(searchError)"
      />
      <select v-model="typeFilter" class="input type" aria-label="Filtrar por tipo">
        <option value="">Todos los tipos</option>
        <option v-for="type in roomTypes" :key="type.id" :value="type.id">{{ type.name }}</option>
      </select>
      <select v-model="statusFilter" class="input type" aria-label="Filtrar por estado">
        <option value="">Todos los estados</option>
        <option v-for="status in STATUS_ORDER" :key="status" :value="status">{{ ROOM_STATUS[status].label }}</option>
      </select>
      <label class="check">
        <input v-model="showInactive" type="checkbox" />
        Mostrar inactivas
      </label>
      <button type="button" class="btn btn-primary new" @click="openCreate">Nueva habitación</button>
    </div>

    <span v-if="searchError" class="field-error">{{ searchError }}</span>

    <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
      {{ message.text }}
    </p>

    <p v-if="loading" class="empty">Cargando habitaciones…</p>
    <p v-else-if="!rooms.length" class="empty">
      {{
        pageInfo.totalElements === 0 && !query && !typeFilter && !statusFilter
          ? 'Esta sucursal todavía no tiene habitaciones. Crea la primera con "Nueva habitación".'
          : 'No hay habitaciones con estos filtros.'
      }}
    </p>

    <div v-else class="grid">
      <AdminRoomCard v-for="room in rooms" :key="room.id" :room="room" @select="openEdit" />
    </div>

    <AppPagination
      :page="pageInfo.page"
      :total-pages="pageInfo.totalPages"
      :total-elements="pageInfo.totalElements"
      label="habitaciones"
      singular="habitación"
      @change="changePage"
    />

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
  width: 170px;
}

.type {
  width: 170px;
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
