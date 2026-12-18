<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import AppPagination from '@/components/AppPagination.vue'
import UserFormDialog from '@/components/admin/UserFormDialog.vue'
import { getUsers, setUserActive } from '@/api/users'
import { getBranches } from '@/api/catalogs'
import { getAdminStaffShifts } from '@/api/staffShifts'
import { errorCode } from '@/api/http'
import { ALL_ROLES } from '@/config/roles'
import { shiftLabel, shortTime } from '@/config/shifts'
import { useAuthStore } from '@/stores/auth'

const PAGE_SIZE = 20

const ERRORS = {
  cannot_deactivate_self: 'No puedes desactivar tu propia cuenta.',
  user_not_found: 'El usuario ya no existe.',
  network_error: 'No hay conexión con el servidor.',
}

const auth = useAuthStore()

const users = ref([])
const branches = ref([])
const shifts = ref([])
const pageInfo = ref({ page: 0, totalPages: 1, totalElements: 0 })
const page = ref(0)
const loading = ref(true)
const message = ref({ type: '', text: '' })

const search = ref('')
const query = ref('')
const roleFilter = ref('')
const branchFilter = ref('')
const shiftFilter = ref('')
const statusFilter = ref('') // '' | 'true' | 'false'

const formOpen = ref(false)
const editing = ref(null)
const toggling = ref(null) // usuario a activar o desactivar
const working = ref(false)

const currentUserId = computed(() => auth.user?.userId ?? null)
const branchNames = computed(() => Object.fromEntries(branches.value.map((b) => [b.id, b.name])))
const shiftsById = computed(() => Object.fromEntries(shifts.value.map((s) => [s.id, s])))

async function load() {
  loading.value = true
  try {
    const result = await getUsers({
      q: query.value,
      role: roleFilter.value,
      branchId: branchFilter.value,
      staffShiftId: shiftFilter.value,
      active: statusFilter.value === '' ? undefined : statusFilter.value === 'true',
      page: page.value,
      size: PAGE_SIZE,
      sort: 'fullName',
    })
    users.value = result.content
    pageInfo.value = result
  } catch (error) {
    notify('error', ERRORS[errorCode(error)] ?? `No se pudo cargar el personal (${errorCode(error)}).`)
  } finally {
    loading.value = false
  }
}

function reloadFromStart() {
  page.value = 0
  load()
}

watch([query, roleFilter, branchFilter, shiftFilter, statusFilter], reloadFromStart)

let searchTimer = null
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => (query.value = value.trim()), 350)
})

onMounted(async () => {
  const [branchList, shiftList] = await Promise.allSettled([getBranches(), getAdminStaffShifts()])
  // sin sucursales o turnos la lista funciona igual; solo se muestra el número
  if (branchList.status === 'fulfilled') branches.value = branchList.value
  if (shiftList.status === 'fulfilled') shifts.value = shiftList.value
  load()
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

function openEdit(user) {
  editing.value = user
  formOpen.value = true
}

function onSaved(user, wasEdit) {
  formOpen.value = false
  notify('ok', wasEdit ? `Se actualizó a ${user.fullName}.` : `Se creó el usuario ${user.username}.`)
  load()
}

async function confirmToggle() {
  const user = toggling.value
  working.value = true
  try {
    await setUserActive(user.id, !user.active)
    notify('ok', user.active ? `${user.fullName} quedó desactivado.` : `${user.fullName} quedó activo.`)
    load()
  } catch (error) {
    notify('error', ERRORS[errorCode(error)] ?? 'No se pudo cambiar el estado.')
  } finally {
    working.value = false
    toggling.value = null
  }
}

function formatDate(iso) {
  return iso ? new Date(iso).toLocaleDateString('es-GT', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
}
</script>

<template>
  <section class="users">
    <header class="head">
      <div>
        <h1>Usuarios</h1>
        <p class="sub">Personal de las sucursales y sus permisos.</p>
      </div>
      <button type="button" class="btn btn-primary" @click="openCreate">Nuevo usuario</button>
    </header>

    <div class="toolbar">
      <input
        v-model="search"
        class="input search"
        type="search"
        maxlength="150"
        placeholder="Nombre o usuario"
        aria-label="Buscar por nombre o usuario"
      />
      <select v-model="roleFilter" class="input" aria-label="Filtrar por rol">
        <option value="">Todos los roles</option>
        <option v-for="role in ALL_ROLES" :key="role" :value="role">{{ role }}</option>
      </select>
      <select v-model="branchFilter" class="input" aria-label="Filtrar por sucursal">
        <option value="">Todas las sucursales</option>
        <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}</option>
      </select>
      <select v-model="shiftFilter" class="input" aria-label="Filtrar por turno">
        <option value="">Todos los turnos</option>
        <option v-for="s in shifts" :key="s.id" :value="s.id">{{ shiftLabel(s.name) }}</option>
      </select>
      <select v-model="statusFilter" class="input" aria-label="Filtrar por estado">
        <option value="">Activos e inactivos</option>
        <option value="true">Solo activos</option>
        <option value="false">Solo inactivos</option>
      </select>
    </div>

    <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
      {{ message.text }}
    </p>

    <p v-if="loading" class="empty">Cargando personal…</p>
    <p v-else-if="!users.length" class="empty">No hay usuarios con estos filtros.</p>

    <div v-else class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Usuario</th>
            <th>Rol</th>
            <th>Sucursal</th>
            <th>Turno</th>
            <th>Estado</th>
            <th>Alta</th>
            <th class="actions-col"><span class="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="user in users" :key="user.id" :class="{ inactive: !user.active }">
            <td>
              <span class="name">
                {{ user.fullName }}
                <span v-if="user.id === currentUserId" class="you">tú</span>
              </span>
            </td>
            <td class="username">{{ user.username }}</td>
            <td>{{ user.role }}</td>
            <td>{{ user.branchId ? (branchNames[user.branchId] ?? `Sucursal ${user.branchId}`) : 'Todas' }}</td>
            <td>
              <template v-if="user.staffShiftId">
                {{ shiftLabel(shiftsById[user.staffShiftId]?.name) ?? `Turno ${user.staffShiftId}` }}
                <span v-if="shiftsById[user.staffShiftId]" class="hours">
                  {{ shortTime(shiftsById[user.staffShiftId].startTime) }}–{{ shortTime(shiftsById[user.staffShiftId].endTime) }}
                </span>
              </template>
              <span v-else class="muted">—</span>
            </td>
            <td>
              <span class="state" :class="user.active ? 'on' : 'off'">{{ user.active ? 'Activo' : 'Inactivo' }}</span>
            </td>
            <td class="muted">{{ formatDate(user.createdAt) }}</td>
            <td class="actions-col">
              <button type="button" class="link" @click="openEdit(user)">Editar</button>
              <button
                v-if="user.id !== currentUserId"
                type="button"
                class="link"
                :class="{ danger: user.active }"
                @click="toggling = user"
              >
                {{ user.active ? 'Desactivar' : 'Activar' }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppPagination
      :page="pageInfo.page"
      :total-pages="pageInfo.totalPages"
      :total-elements="pageInfo.totalElements"
      label="usuarios"
      singular="usuario"
      @change="changePage"
    />

    <UserFormDialog
      :open="formOpen"
      :user="editing"
      :branches="branches"
      :shifts="shifts"
      :current-user-id="currentUserId"
      @close="formOpen = false"
      @saved="onSaved"
    />

    <AppDialog
      :open="Boolean(toggling)"
      :title="toggling ? `${toggling.active ? 'Desactivar' : 'Activar'} a ${toggling.fullName}` : ''"
      @close="toggling = null"
    >
      <div v-if="toggling" class="confirm">
        <p v-if="toggling.active">
          No podrá iniciar sesión y se cerrarán sus sesiones abiertas. Su historial se conserva y el nombre de
          usuario queda reservado.
        </p>
        <p v-else>Podrá volver a iniciar sesión con su contraseña actual.</p>
        <div class="confirm-actions">
          <button type="button" class="btn btn-secondary" @click="toggling = null">Cancelar</button>
          <button type="button" class="btn btn-primary" :disabled="working" @click="confirmToggle">
            {{ working ? 'Guardando…' : toggling.active ? 'Desactivar' : 'Activar' }}
          </button>
        </div>
      </div>
    </AppDialog>
  </section>
</template>

<style scoped>
.users {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}

.head h1 {
  font-size: 30px;
}

.sub {
  margin: 4px 0 0;
  color: var(--ink-2);
}

.head .btn {
  height: 42px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.toolbar .input {
  width: 190px;
  height: 42px;
}

.toolbar .search {
  width: 220px;
}

.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--surface);
}

.table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}

.table th {
  padding: 12px 16px;
  border-bottom: 1px solid var(--line);
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 600;
  text-align: left;
  white-space: nowrap;
}

.table td {
  padding: 12px 16px;
  border-bottom: 1px solid var(--line);
  vertical-align: middle;
  white-space: nowrap;
}

.table tbody tr:last-child td {
  border-bottom: none;
}

.table tbody tr:hover {
  background: var(--surface-2);
}

.inactive td {
  color: var(--ink-2);
}

.name {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}

.you {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--crimson-soft);
  color: var(--coral);
  font-size: 12px;
}

.table .username {
  color: var(--ink-2);
}

.hours {
  display: block;
  color: var(--ink-2);
  font-size: 13px;
}

.state {
  font-weight: 600;
}

.state.on {
  color: var(--ok);
}

.state.off {
  color: var(--ink-2);
}

.muted {
  color: var(--ink-2);
}

.table .actions-col {
  text-align: right;
}

.link {
  margin-left: 14px;
  padding: 4px 0;
  border: none;
  background: none;
  color: var(--coral);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.link:hover {
  text-decoration: underline;
}

.link.danger {
  color: var(--danger);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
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
  .toolbar .input,
  .toolbar .search {
    width: 100%;
  }
}
</style>
