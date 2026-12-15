<script setup>
import { ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import AppPagination from '@/components/AppPagination.vue'
import BranchFormDialog from './BranchFormDialog.vue'
import { BRANCHES_CONNECTED, getAdminBranches, setBranchActive } from '@/api/branches'
import { errorCode } from '@/api/http'

const emit = defineEmits(['view-rooms', 'changed'])

const PAGE_SIZE = 12
const ERRORS = {
  branch_in_use: 'No se puede desactivar: tiene habitaciones ocupadas o reservadas.',
  branch_not_found: 'La sucursal ya no existe.',
  network_error: 'No hay conexión con el servidor.',
}

const branches = ref([])
const pageInfo = ref({ page: 0, totalPages: 1, totalElements: 0 })
const page = ref(0)
const loading = ref(true)
const message = ref({ type: '', text: '' })
const search = ref('')
const query = ref('')
const showInactive = ref(false)

const formOpen = ref(false)
const editing = ref(null)
const toggling = ref(null)
const working = ref(false)

async function load() {
  loading.value = true
  try {
    const result = await getAdminBranches({
      q: query.value,
      active: showInactive.value ? undefined : true,
      page: page.value,
      size: PAGE_SIZE,
    })
    branches.value = result.content
    pageInfo.value = result
  } catch (error) {
    notify('error', ERRORS[errorCode(error)] ?? `No se pudieron cargar las sucursales (${errorCode(error)}).`)
  } finally {
    loading.value = false
  }
}

function reloadFromStart() {
  page.value = 0
  load()
}

watch([query, showInactive], reloadFromStart, { immediate: true })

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

function askToggle(branch) {
  formOpen.value = false
  toggling.value = branch
}

async function confirmToggle() {
  const branch = toggling.value
  working.value = true
  try {
    await setBranchActive(branch.id, !branch.active)
    notify('ok', branch.active ? `${branch.name} quedó desactivada.` : `${branch.name} quedó activa.`)
    emit('changed')
    load()
  } catch (error) {
    notify('error', ERRORS[errorCode(error)] ?? 'No se pudo cambiar el estado.')
  } finally {
    working.value = false
    toggling.value = null
  }
}
</script>

<template>
  <div class="panel-body">
    <p v-if="!BRANCHES_CONNECTED" class="notice notice-warn">
      Vista previa: el backend todavía no tiene los endpoints para crear o editar sucursales, así que estos datos son
      simulados y no se guardan.
    </p>

    <div class="toolbar">
      <input v-model="search" class="input search" type="search" maxlength="100" placeholder="Buscar sucursal" aria-label="Buscar sucursal" />
      <label class="check">
        <input v-model="showInactive" type="checkbox" />
        Mostrar inactivas
      </label>
      <button type="button" class="btn btn-primary new" @click="openCreate">Nueva sucursal</button>
    </div>

    <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
      {{ message.text }}
    </p>

    <p v-if="loading" class="empty">Cargando sucursales…</p>
    <p v-else-if="!branches.length" class="empty">No hay sucursales con estos filtros.</p>

    <div v-else class="grid">
      <article v-for="branch in branches" :key="branch.id" class="card" :class="{ inactive: !branch.active }">
        <header class="card-head">
          <h3>{{ branch.name }}</h3>
          <span class="state" :class="branch.active ? 'on' : 'off'">{{ branch.active ? 'Activa' : 'Inactiva' }}</span>
        </header>
        <p class="address">{{ branch.address }}</p>
        <p class="phone">Tel. {{ branch.phone }}</p>
        <p class="rooms">
          <strong>{{ branch.activeRoomCount }}</strong> habitaciones activas
          <span v-if="branch.roomCount !== branch.activeRoomCount" class="muted">de {{ branch.roomCount }}</span>
        </p>
        <footer class="card-actions">
          <button type="button" class="link" @click="openEdit(branch)">Editar</button>
          <button v-if="branch.active" type="button" class="link" @click="emit('view-rooms', branch)">
            Ver habitaciones
          </button>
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
      @toggle="askToggle"
    />

    <AppDialog
      :open="Boolean(toggling)"
      :title="toggling ? `${toggling.active ? 'Desactivar' : 'Activar'} ${toggling.name}` : ''"
      @close="toggling = null"
    >
      <div v-if="toggling" class="confirm">
        <p v-if="toggling.active">
          Sus habitaciones dejarán de aparecer en el tablero y no se le podrá asignar personal nuevo. Su historial se
          conserva.
        </p>
        <p v-else>La sucursal y sus habitaciones activas volverán a estar disponibles.</p>
        <div class="confirm-actions">
          <button type="button" class="btn btn-secondary" @click="toggling = null">Cancelar</button>
          <button type="button" class="btn btn-primary" :disabled="working" @click="confirmToggle">
            {{ working ? 'Guardando…' : toggling.active ? 'Desactivar' : 'Activar' }}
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

.card.inactive {
  opacity: 0.6;
}

.card p {
  margin: 0;
}

.card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 4px;
}

.card-head h3 {
  font-size: 19px;
}

.state {
  font-size: 13px;
  font-weight: 700;
}

.state.on {
  color: var(--ok);
}

.state.off {
  color: var(--ink-2);
}

.address,
.phone {
  color: var(--ink-2);
  font-size: 14px;
}

.rooms {
  margin-top: 10px !important;
  font-size: 14px;
}

.muted {
  color: var(--ink-2);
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
