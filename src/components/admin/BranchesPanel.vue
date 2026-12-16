<script setup>
import { ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import AppPagination from '@/components/AppPagination.vue'
import BranchFormDialog from './BranchFormDialog.vue'
import { countActiveRooms, deleteBranch, getAdminBranches } from '@/api/branches'
import { errorCode } from '@/api/http'

const emit = defineEmits(['view-rooms', 'changed'])

const PAGE_SIZE = 12
const ERRORS = {
  branch_in_use: 'No se puede eliminar: tiene habitaciones, personal u otros registros asociados.',
  branch_not_found: 'La sucursal ya no existe.',
  network_error: 'No hay conexión con el servidor.',
}

const branches = ref([])
const roomCounts = ref({}) // branchId -> habitaciones activas
const pageInfo = ref({ page: 0, totalPages: 1, totalElements: 0 })
const page = ref(0)
const loading = ref(true)
const message = ref({ type: '', text: '' })
const search = ref('')
const query = ref('')

const formOpen = ref(false)
const editing = ref(null)
const deleting = ref(null)
const working = ref(false)

async function load() {
  loading.value = true
  try {
    const result = await getAdminBranches({ q: query.value, page: page.value, size: PAGE_SIZE })
    branches.value = result.content
    pageInfo.value = result
    loadRoomCounts()
  } catch (error) {
    notify('error', ERRORS[errorCode(error)] ?? `No se pudieron cargar las sucursales (${errorCode(error)}).`)
  } finally {
    loading.value = false
  }
}

// El conteo es informativo: si falla, la tarjeta simplemente no lo muestra
async function loadRoomCounts() {
  const counts = await Promise.all(
    branches.value.map((b) => countActiveRooms(b.id).then((n) => [b.id, n]).catch(() => [b.id, null])),
  )
  roomCounts.value = Object.fromEntries(counts)
}

function reloadFromStart() {
  page.value = 0
  load()
}

watch(query, reloadFromStart, { immediate: true })

let searchTimer = null
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => (query.value = value.trim()), 350)
})

function notify(type, text) {
  message.value = { type, text }
}

function changePage(value) {
  page.value = value
  load()
}

function openCreate() {
  editing.value = null
  formOpen.value = true
}

function openEdit(branch) {
  editing.value = branch
  formOpen.value = true
}

function onSaved(branch, wasEdit) {
  formOpen.value = false
  notify('ok', wasEdit ? `${branch.name} actualizada.` : `${branch.name} creada.`)
  emit('changed')
  load()
}

function askDelete(branch) {
  formOpen.value = false
  deleting.value = branch
}

async function confirmDelete() {
  const branch = deleting.value
  working.value = true
  try {
    await deleteBranch(branch.id)
    notify('ok', `${branch.name} fue eliminada.`)
    emit('changed')
    load()
  } catch (error) {
    notify('error', ERRORS[errorCode(error)] ?? 'No se pudo eliminar la sucursal.')
  } finally {
    working.value = false
    deleting.value = null
  }
}

function roomsText(branchId) {
  const count = roomCounts.value[branchId]
  if (count === undefined || count === null) return ''
  return count === 1 ? '1 habitación activa' : `${count} habitaciones activas`
}
</script>

<template>
  <div class="panel-body">
    <div class="toolbar">
      <input v-model="search" class="input search" type="search" maxlength="100" placeholder="Buscar sucursal" aria-label="Buscar sucursal" />
      <button type="button" class="btn btn-primary new" @click="openCreate">Nueva sucursal</button>
    </div>

    <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
      {{ message.text }}
    </p>

    <p v-if="loading" class="empty">Cargando sucursales…</p>
    <p v-else-if="!branches.length" class="empty">
      {{ query ? 'No hay sucursales con ese nombre.' : 'Todavía no hay sucursales. Crea la primera con "Nueva sucursal".' }}
    </p>

    <div v-else class="grid">
      <article v-for="branch in branches" :key="branch.id" class="card">
        <h3>{{ branch.name }}</h3>
        <p class="address">{{ branch.address }}</p>
        <p class="phone">Tel. {{ branch.phone }}</p>
        <p class="rooms">{{ roomsText(branch.id) }}</p>
        <footer class="card-actions">
          <button type="button" class="link" @click="openEdit(branch)">Editar</button>
          <button type="button" class="link" @click="emit('view-rooms', branch)">Ver habitaciones</button>
        </footer>
      </article>
    </div>

    <AppPagination
      :page="pageInfo.page"
      :total-pages="pageInfo.totalPages"
      :total-elements="pageInfo.totalElements"
      label="sucursales"
      singular="sucursal"
      @change="changePage"
    />

    <BranchFormDialog
      :open="formOpen"
      :branch="editing"
      @close="formOpen = false"
      @saved="onSaved"
      @delete="askDelete"
    />

    <AppDialog :open="Boolean(deleting)" :title="deleting ? `Eliminar ${deleting.name}` : ''" @close="deleting = null">
      <div v-if="deleting" class="confirm">
        <p>
          Se borrará definitivamente. Si tiene habitaciones, personal u otros registros, el sistema no lo permitirá y
          primero tendrás que moverlos o desactivarlos.
        </p>
        <div class="confirm-actions">
          <button type="button" class="btn btn-secondary" @click="deleting = null">Cancelar</button>
          <button type="button" class="btn btn-primary" :disabled="working" @click="confirmDelete">
            {{ working ? 'Eliminando…' : 'Eliminar' }}
          </button>
        </div>
      </div>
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
  gap: 12px;
}

.search {
  width: 240px;
  height: 42px;
}

.new {
  height: 42px;
  margin-left: auto;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 14px;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 18px 20px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--surface);
}

.card p {
  margin: 0;
}

.card h3 {
  margin-bottom: 4px;
  font-size: 19px;
}

.address,
.phone {
  color: var(--ink-2);
  font-size: 14px;
}

.rooms {
  min-height: 21px;
  margin-top: 10px !important;
  font-size: 14px;
  font-weight: 600;
}

.card-actions {
  display: flex;
  gap: 18px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}

.link {
  padding: 0;
  border: none;
  background: none;
  color: var(--coral);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.link:hover {
  text-decoration: underline;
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

.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

@media (max-width: 720px) {
  .search {
    width: 100%;
  }

  .new {
    width: 100%;
    margin-left: 0;
  }
}
</style>
