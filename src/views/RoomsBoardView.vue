<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getBoardSnapshot } from '@/api/rooms'
import { getBranches } from '@/api/catalogs'
import { errorCode } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { ROLES } from '@/config/roles'
import { ROOM_STATUS, STATUS_ORDER } from '@/config/rooms'
import { roomTiming } from '@/utils/roomTiming'
import RoomCard from '@/components/RoomCard.vue'
import AppDialog from '@/components/AppDialog.vue'
import { SHIFT_LABELS } from '@/config/rooms'
import { formatClock, formatMinutes, minutesSince } from '@/utils/time'
import { useBoardEvents } from '@/composables/useBoardEvents'

// Fuente de actualización: el canal SSE /api/rooms/events avisa cada cambio y se vuelve a
// pedir el tablero. Si el canal se cae, se consulta cada 30 s mientras reconecta.
const FALLBACK_MS = 30_000
const TICK_MS = 5_000
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

const router = useRouter()
const auth = useAuthStore()

// Gerencia puede revisar cualquier sucursal; recepción solo la suya
const canChooseBranch = computed(() => auth.role !== ROLES.RECEPTIONIST)
const branches = ref([])
const branchId = ref(auth.user?.branchId ?? null)

const rooms = ref([])
const loading = ref(true)
const error = ref('')
const lastUpdate = ref(null)
const now = ref(Date.now())
const clockOffset = ref(0) // diferencia con la hora del servidor, para que el contador no dependa del reloj local
const alertMinutes = ref(null)
const statusFilter = ref('ALL')
const typeFilter = ref('ALL')

// Los avisos pueden llegar en ráfaga: si ya hay una consulta en curso se deja una sola
// pendiente, y una respuesta vieja nunca reemplaza a una más nueva
let loadingNow = false
let pending = false
let requestId = 0

async function load() {
  if (loadingNow) {
    pending = true
    return
  }
  loadingNow = true
  const current = ++requestId
  try {
    const snapshot = await getBoardSnapshot(branchId.value)
    if (current !== requestId) return
    rooms.value = snapshot.rooms
    if (snapshot.serverTime) clockOffset.value = new Date(snapshot.serverTime).getTime() - Date.now()
    alertMinutes.value = snapshot.shiftAlertMinutes
    lastUpdate.value = Date.now()
    now.value = Date.now() + clockOffset.value
    error.value = ''
  } catch (err) {
    const code = errorCode(err)
    error.value =
      code === 'network_error'
        ? 'No hay conexión con el servidor.'
        : `No se pudieron cargar las habitaciones (${code}).`
  } finally {
    loading.value = false
    loadingNow = false
    if (pending) {
      pending = false
      load()
    }
  }
}

const events = useBoardEvents(() => load())

let refreshTimer = null
let tickTimer = null
async function loadBranches() {
  if (!canChooseBranch.value) return
  try {
    branches.value = await getBranches()
    if (!branchId.value) branchId.value = branches.value[0]?.id ?? null
  } catch {
    // sin la lista de sucursales el tablero sigue mostrando la del usuario
  }
}

function changeBranch() {
  loading.value = true
  rooms.value = []
  requestId++
  if (useMocks) load()
  else events.connect(branchId.value)
}

function refreshWhenVisible() {
  if (document.visibilityState === 'visible') load()
}

onMounted(async () => {
  await loadBranches()
  // primero se abre el canal: su board-ready dispara la primera consulta
  if (useMocks) load()
  else events.connect(branchId.value)
  refreshTimer = setInterval(() => {
    if (!events.live.value) load()
  }, FALLBACK_MS)
  tickTimer = setInterval(() => (now.value = Date.now() + clockOffset.value), TICK_MS)
  document.addEventListener('visibilitychange', refreshWhenVisible)
})
onUnmounted(() => {
  clearInterval(refreshTimer)
  clearInterval(tickTimer)
  document.removeEventListener('visibilitychange', refreshWhenVisible)
})

const counts = computed(() => {
  const result = Object.fromEntries(STATUS_ORDER.map((status) => [status, 0]))
  for (const room of rooms.value) result[room.status] = (result[room.status] ?? 0) + 1
  return result
})

const types = computed(() => [...new Set(rooms.value.map((room) => room.roomType))])

const visibleRooms = computed(() =>
  rooms.value.filter(
    (room) =>
      (statusFilter.value === 'ALL' || room.status === statusFilter.value) &&
      (typeFilter.value === 'ALL' || room.roomType === typeFilter.value),
  ),
)

// Turnos por vencer o vencidos y reservas por expirar, lo más urgente primero
const alerts = computed(() =>
  rooms.value
    .map((room) => ({ room, timing: roomTiming(room, now.value) }))
    .filter(({ timing }) => timing.tone !== 'normal')
    .sort((a, b) => a.timing.urgency - b.timing.urgency),
)

const updatedText = computed(() => {
  if (!lastUpdate.value) return ''
  if (events.live.value) return 'En vivo: los cambios aparecen solos'
  const seconds = Math.max(0, Math.round((now.value - clockOffset.value - lastUpdate.value) / 1000))
  return seconds < 60 ? `Actualizado hace ${seconds} s` : `Actualizado hace ${Math.round(seconds / 60)} min`
})

// Ficha de solo lectura: gerencia la ve para cualquier habitación; recepción para las que
// no llevan a una acción (reservada, en limpieza, mantenimiento)
const infoRoom = ref(null)
const infoTiming = computed(() => (infoRoom.value ? roomTiming(infoRoom.value, now.value) : null))

function since(iso) {
  return iso ? `desde las ${formatClock(iso)}, hace ${formatMinutes(minutesSince(iso, now.value))}` : ''
}

function openRoom(room) {
  if (auth.role !== ROLES.RECEPTIONIST || !['AVAILABLE', 'OCCUPIED'].includes(room.status)) {
    infoRoom.value = room
    return
  }
  if (room.status === 'AVAILABLE') {
    router.push({ name: 'entradas-salidas', query: { tab: 'entrada', habitacion: room.id } })
  } else if (room.status === 'OCCUPIED') {
    router.push({ name: 'entradas-salidas', query: { tab: 'salida', habitacion: room.id } })
  }
}
</script>

<template>
  <section class="board">
    <header class="head">
      <div>
        <h1>Habitaciones</h1>
        <p class="updated" :class="{ stale: error }">{{ error ? 'Sin conexión' : updatedText }}</p>
      </div>
      <div class="head-actions">
        <select
          v-if="canChooseBranch && branches.length > 1"
          v-model="branchId"
          class="input branch"
          aria-label="Sucursal"
          @change="changeBranch"
        >
          <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
        <button type="button" class="btn btn-secondary" :disabled="loading" @click="load">Actualizar</button>
      </div>
    </header>

    <div class="filters">
      <div class="chips" role="group" aria-label="Filtrar por estado">
        <button
          type="button"
          class="chip"
          :class="{ active: statusFilter === 'ALL' }"
          @click="statusFilter = 'ALL'"
        >
          Todas <b>{{ rooms.length }}</b>
        </button>
        <button
          v-for="status in STATUS_ORDER"
          :key="status"
          type="button"
          class="chip"
          :class="{ active: statusFilter === status }"
          :style="{ '--status': ROOM_STATUS[status].color }"
          @click="statusFilter = status"
        >
          <span class="dot"></span>{{ ROOM_STATUS[status].label }} <b>{{ counts[status] }}</b>
        </button>
      </div>

      <select v-model="typeFilter" class="input type-select" aria-label="Filtrar por tipo">
        <option value="ALL">Todos los tipos</option>
        <option v-for="type in types" :key="type" :value="type">{{ type }}</option>
      </select>
    </div>

    <p v-if="error" class="notice notice-error">
      {{ error }}
      <button type="button" class="retry" @click="load">Reintentar</button>
    </p>

    <div class="layout">
      <div>
        <p v-if="loading" class="empty">Cargando habitaciones…</p>
        <p v-else-if="!rooms.length && !error" class="empty">
          Esta sucursal todavía no tiene habitaciones activas. El administrador puede crearlas en Sucursales y habitaciones.
        </p>
        <p v-else-if="!visibleRooms.length && !error" class="empty">No hay habitaciones con estos filtros.</p>
        <div v-else class="grid">
          <RoomCard v-for="room in visibleRooms" :key="room.id" :room="room" :now="now" @select="openRoom" />
        </div>
      </div>

      <aside class="alerts panel">
        <h2>Atención</h2>
        <p v-if="!alerts.length" class="empty-alerts">Nada pendiente por ahora.</p>
        <ul v-else>
          <li v-for="{ room, timing } in alerts" :key="room.id" :class="`tone-${timing.tone}`">
            <span class="alert-number">{{ room.number }}</span>
            <span>
              <span class="alert-text">{{ timing.text }}</span>
              <span class="alert-sub">{{ ROOM_STATUS[room.status]?.label }}, {{ room.roomType }}</span>
            </span>
          </li>
        </ul>
      </aside>
    </div>

    <AppDialog :open="Boolean(infoRoom)" :title="infoRoom ? `Habitación ${infoRoom.number}` : ''" @close="infoRoom = null">
      <div v-if="infoRoom" class="info" :style="{ '--status': ROOM_STATUS[infoRoom.status]?.color }">
        <div class="info-head">
          <span class="info-status"><i></i>{{ ROOM_STATUS[infoRoom.status]?.label }}</span>
          <span class="muted">{{ since(infoRoom.statusSince) }}</span>
        </div>

        <dl class="info-grid">
          <div>
            <dt>Tipo</dt>
            <dd>{{ infoRoom.roomType }}</dd>
          </div>
          <div>
            <dt>Garaje</dt>
            <dd>{{ infoRoom.garageNumber ?? '—' }}</dd>
          </div>

          <template v-if="infoRoom.stay">
            <div>
              <dt>Cliente</dt>
              <dd>{{ infoRoom.stay.plate ?? 'Código anónimo' }}</dd>
            </div>
            <div>
              <dt>Turno</dt>
              <dd>{{ SHIFT_LABELS[infoRoom.stay.shiftCode] ?? infoRoom.stay.shiftCode }}</dd>
            </div>
            <div>
              <dt>Entrada</dt>
              <dd>{{ formatClock(infoRoom.stay.checkInAt) }}</dd>
            </div>
            <div>
              <dt>Salida prevista</dt>
              <dd>{{ formatClock(infoRoom.stay.expectedCheckOutAt) }}</dd>
            </div>
          </template>

          <template v-if="infoRoom.reservation">
            <div>
              <dt>Llegada esperada</dt>
              <dd>{{ formatClock(infoRoom.reservation.expectedArrivalAt) }}</dd>
            </div>
            <div>
              <dt>Se libera a las</dt>
              <dd>{{ formatClock(infoRoom.reservation.expiresAt) }}</dd>
            </div>
          </template>

          <div v-if="infoRoom.housekeeper || infoRoom.cleaning">
            <dt>Camarera</dt>
            <dd>{{ infoRoom.housekeeper ?? 'En cola, sin asignar' }}</dd>
          </div>
          <div v-if="infoRoom.cleaning?.startedAt">
            <dt>Empezó a limpiar</dt>
            <dd>{{ formatClock(infoRoom.cleaning.startedAt) }}</dd>
          </div>
        </dl>

        <p v-if="infoRoom.maintenanceNote" class="info-note">{{ infoRoom.maintenanceNote }}</p>
        <p v-if="infoTiming && infoTiming.tone !== 'normal'" class="info-alert" :class="`tone-${infoTiming.tone}`">
          {{ infoTiming.text }}
        </p>

        <div class="info-actions">
          <button
            v-if="auth.role === ROLES.MANAGER && ['CLEANING', 'MAINTENANCE'].includes(infoRoom.status)"
            type="button"
            class="btn btn-secondary"
            @click="router.push({ name: 'supervision-limpieza' })"
          >
            Ver en Limpieza
          </button>
          <button type="button" class="btn btn-primary" @click="infoRoom = null">Cerrar</button>
        </div>
        <p v-if="auth.role !== ROLES.RECEPTIONIST" class="muted small">
          Vista de consulta: las entradas, salidas y cobros los registra recepción.
        </p>
      </div>
    </AppDialog>
  </section>
</template>

<style scoped>
.board {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.head h1 {
  font-size: 30px;
}

.updated {
  margin: 4px 0 0;
  color: var(--ink-2);
  font-size: 14px;
}

.updated.stale {
  color: var(--danger);
}

.head-actions {
  display: flex;
  gap: 10px;
}

.head .btn,
.branch {
  height: 42px;
}

.branch {
  width: 200px;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  color: var(--ink-2);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.chip b {
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.chip:hover {
  color: var(--ink);
}

.chip.active {
  border-color: var(--crimson);
  background: var(--crimson-soft);
  color: var(--ink);
}

.chip:focus-visible {
  outline: none;
  box-shadow: 0 0 0 4px var(--crimson-ring);
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--status);
}

.type-select {
  width: auto;
  min-width: 180px;
  height: 38px;
}

.retry {
  margin-left: 8px;
  padding: 0;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}

.layout {
  display: grid;
  grid-template-columns: 1fr 280px;
  gap: 20px;
  align-items: start;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 14px;
}

.empty {
  margin: 0;
  padding: 28px;
  border: 1px dashed var(--line);
  border-radius: 16px;
  color: var(--ink-2);
}

.alerts {
  position: sticky;
  top: 88px;
  padding: 20px;
}

.alerts h2 {
  font-size: 17px;
}

.alerts ul {
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}

.alerts li {
  display: flex;
  gap: 12px;
  padding: 12px 0;
  border-top: 1px solid var(--line);
}

.alerts li:first-child {
  border-top: none;
}

.alert-number {
  min-width: 34px;
  font-weight: 700;
}

.alert-text {
  display: block;
  font-size: 14px;
  font-weight: 600;
}

.tone-warn .alert-text {
  color: var(--alert);
}

.tone-danger .alert-text {
  color: var(--danger);
}

.alert-sub {
  display: block;
  color: var(--ink-2);
  font-size: 13px;
}

.empty-alerts {
  margin: 10px 0 0;
  color: var(--ink-2);
  font-size: 14px;
}

@media (max-width: 1000px) {
  .layout {
    grid-template-columns: 1fr;
  }

  .alerts {
    position: static;
    order: -1;
  }
}

@media (max-width: 560px) {
  .grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
  }

  .type-select {
    width: 100%;
  }
}
.info {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: min(440px, 80vw);
}

.info p {
  margin: 0;
}

.info-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.info-status {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--status) 16%, transparent);
  color: var(--status);
  font-weight: 700;
}

.info-status i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--status);
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 20px;
  margin: 0;
  padding: 16px;
  border-radius: 14px;
  background: var(--surface-2);
}

.info-grid dt {
  color: var(--ink-2);
  font-size: 12px;
}

.info-grid dd {
  margin: 2px 0 0;
  font-size: 16px;
  font-weight: 700;
}

.info-note {
  padding: 12px 14px;
  border-left: 3px solid var(--estado-mantenimiento);
  border-radius: 8px;
  background: var(--bg);
}

.info-alert {
  font-weight: 700;
}

.info-alert.tone-warn {
  color: var(--alert);
}

.info-alert.tone-danger {
  color: var(--danger);
}

.info-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.small {
  font-size: 12px;
}
</style>
