<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { getDeliveredToday, getOrders, updateOrderStatus } from '@/api/orders'
import { errorCode } from '@/api/http'
import { formatClock, formatMinutes, minutesSince } from '@/utils/time'
import { useKitchenSocket } from '@/composables/useKitchenSocket'

const ERRORS = {
  invalid_order_status: 'Ese pedido ya cambió de estado. La cola se actualizó.',
  invalid_order_transition: 'Ese pedido ya cambió de estado. La cola se actualizó.',
  order_state_changed: 'Ese pedido ya cambió de estado. La cola se actualizó.',
  order_not_found: 'Ese pedido ya no existe.',
  network_error: 'No hay conexión con el servidor.',
}

// Minutos de espera en que el ticket pasa a ámbar y a rojo
const WARN_MINUTES = 10
const LATE_MINUTES = 20

const orders = ref([])
const delivered = ref([])
const loading = ref(true)
const message = ref({ type: '', text: '' })
const working = ref(null)
const now = ref(Date.now())
const fresh = ref(new Set()) // pedidos recién llegados, resaltados unos segundos
const soundOn = ref(false)

let seen = null // ids ya mostrados; null hasta la primera carga
let audio = null

const pending = computed(() => orders.value.filter((o) => o.status === 'PENDING').sort(byOldest))
const preparing = computed(() => orders.value.filter((o) => o.status === 'PREPARING').sort(byOldest))

function byOldest(a, b) {
  return a.orderedAt.localeCompare(b.orderedAt)
}

function waitTone(order) {
  const waited = minutesSince(order.orderedAt, now.value)
  if (waited >= LATE_MINUTES) return 'late'
  if (waited >= WARN_MINUTES) return 'warn'
  return 'ok'
}

function roomLabel(order) {
  return order.roomNumber ? order.roomNumber : `Est. ${order.stayId}`
}

// El navegador solo deja sonar después de que la persona toca la pantalla
function enableSound() {
  audio ??= new AudioContext()
  audio.resume()
  soundOn.value = true
  chime()
}

function chime() {
  if (!soundOn.value || !audio) return
  const t = audio.currentTime
  for (const [i, freq] of [880, 1175].entries()) {
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t + i * 0.18)
    gain.gain.exponentialRampToValueAtTime(0.3, t + i * 0.18 + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.25)
    osc.connect(gain).connect(audio.destination)
    osc.start(t + i * 0.18)
    osc.stop(t + i * 0.18 + 0.3)
  }
}

function announce(newIds) {
  if (!newIds.length) return
  chime()
  navigator.vibrate?.([200, 100, 200])
  fresh.value = new Set([...fresh.value, ...newIds])
  setTimeout(() => {
    const next = new Set(fresh.value)
    newIds.forEach((id) => next.delete(id))
    fresh.value = next
  }, 8000)
}

async function load() {
  try {
    const [open, done] = await Promise.all([getOrders({ status: 'PENDING,PREPARING', size: 100 }), getDeliveredToday()])
    orders.value = open.content
    delivered.value = done
    const ids = orders.value.map((o) => o.id)
    if (seen) announce(ids.filter((id) => !seen.has(id)))
    seen = new Set(ids)
  } catch (e) {
    message.value = { type: 'error', text: `No se pudieron cargar los pedidos (${errorCode(e)}).` }
  } finally {
    loading.value = false
    now.value = Date.now()
  }
}

// Los pedidos llegan al instante por el canal; si se cae, se consulta cada 15 s
const socket = useKitchenSocket(() => load())

let timer = null
let tick = null
onMounted(() => {
  load()
  timer = setInterval(() => {
    if (!socket.live.value) load()
  }, 15_000)
  tick = setInterval(() => (now.value = Date.now()), 15_000)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  clearInterval(tick)
  audio?.close()
})

async function advance(order, status) {
  working.value = order.id
  message.value = { type: '', text: '' }
  try {
    const result = await updateOrderStatus(order.id, status)
    if (status === 'DELIVERED') {
      const alerts = result.lowStockAlerts ?? []
      message.value = {
        type: alerts.length ? 'warn' : 'ok',
        text: alerts.length
          ? `Pedido de la ${roomLabel(order)} entregado. Quedó bajo el mínimo: ${alerts.map((a) => `${a.productName} (${a.stock} de ${a.minimumStock})`).join(', ')}.`
          : `Pedido de la ${roomLabel(order)} entregado por el pasaplatos.`,
      }
    }
  } catch (e) {
    const code = errorCode(e)
    message.value = { type: 'error', text: ERRORS[code] ?? `No se pudo actualizar el pedido (${code}).` }
  } finally {
    working.value = null
    load()
  }
}

function prepMinutes(order) {
  return (new Date(order.deliveredAt) - new Date(order.orderedAt)) / 60_000
}

function prepTime(order) {
  const m = prepMinutes(order)
  return m < 1 ? 'menos de 1 min' : formatMinutes(m)
}

const averagePrep = computed(() => {
  if (!delivered.value.length) return null
  const avg = delivered.value.reduce((sum, o) => sum + prepMinutes(o), 0) / delivered.value.length
  return avg < 1 ? '< 1 min' : formatMinutes(avg)
})

const lateCount = computed(() => orders.value.filter((o) => waitTone(o) === 'late').length)
</script>

<template>
  <div class="kitchen">
    <div class="stats">
      <div class="stat">
        <span>Por preparar</span>
        <strong>{{ pending.length }}</strong>
      </div>
      <div class="stat">
        <span>En preparación</span>
        <strong>{{ preparing.length }}</strong>
      </div>
      <div class="stat" :class="{ danger: lateCount }">
        <span>Con más de {{ LATE_MINUTES }} min</span>
        <strong>{{ lateCount }}</strong>
      </div>
      <div class="stat">
        <span>Entregados hoy</span>
        <strong>{{ delivered.length }}</strong>
      </div>
      <div class="stat">
        <span>Tiempo promedio</span>
        <strong>{{ averagePrep ?? '—' }}</strong>
      </div>
    </div>

    <div v-if="!soundOn" class="sound-band">
      <p>
        <strong>El sonido está apagado.</strong>
        Actívalo para escuchar un aviso cuando entre un pedido nuevo.
      </p>
      <button type="button" class="btn btn-primary" @click="enableSound">Activar sonido</button>
    </div>

    <div class="bar">
      <p class="legend">
        <span class="dot ok"></span>menos de {{ WARN_MINUTES }} min
        <span class="dot warn"></span>{{ WARN_MINUTES }} a {{ LATE_MINUTES }} min
        <span class="dot late"></span>más de {{ LATE_MINUTES }} min
      </p>
      <span class="indicators">
        <span class="sound-on" :class="{ off: !socket.live.value }">
          <i></i>{{ socket.live.value ? 'En línea' : 'Reconectando…' }}
        </span>
        <span v-if="soundOn" class="sound-on"><i></i>Sonido activo</span>
      </span>
    </div>

    <p v-if="message.text" class="notice" :class="`notice-${message.type}`" role="status">{{ message.text }}</p>

    <p v-if="loading" class="empty-state">Cargando pedidos…</p>

    <div v-else class="kitchen-layout">
      <div class="columns">
        <section
          v-for="col in [
            { key: 'pending', title: 'Por preparar', list: pending, next: 'PREPARING', action: 'Empezar a preparar', empty: 'Al día: no hay pedidos nuevos.' },
            { key: 'preparing', title: 'En preparación', list: preparing, next: 'DELIVERED', action: 'Entregado por el pasaplatos', empty: 'Nada en la plancha ahora.' },
          ]"
          :key="col.key"
          class="column"
        >
          <h2>{{ col.title }} <span class="count">{{ col.list.length }}</span></h2>

          <div v-if="!col.list.length" class="clear">
            <span aria-hidden="true">✓</span>
            {{ col.empty }}
          </div>

          <div v-else class="tickets">
            <article
              v-for="order in col.list"
              :key="order.id"
              class="ticket"
              :class="[waitTone(order), { fresh: fresh.has(order.id) }]"
            >
              <header>
                <span class="room">
                  <small>Hab.</small>
                  {{ roomLabel(order) }}
                </span>
                <span class="clock">
                  <strong>{{ formatMinutes(minutesSince(order.orderedAt, now)) }}</strong>
                  <small>pedido {{ formatClock(order.orderedAt) }}</small>
                </span>
              </header>
              <ul>
                <li v-for="item in order.items" :key="item.productId">
                  <b>{{ item.quantity }}</b> {{ item.name }}
                </li>
              </ul>
              <p class="origin">{{ order.origin === 'ROOM' ? 'Desde la habitación' : 'Desde recepción' }}</p>
              <button
                type="button"
                class="btn btn-block"
                :class="col.key === 'pending' ? 'btn-secondary' : 'btn-primary'"
                :disabled="working === order.id"
                @click="advance(order, col.next)"
              >
                {{ working === order.id ? 'Guardando…' : col.action }}
              </button>
            </article>
          </div>
        </section>
      </div>

      <aside class="panel done">
        <h2>Entregados hoy <span class="count">{{ delivered.length }}</span></h2>
        <p v-if="!delivered.length" class="muted">Aquí aparecen los pedidos que vayas entregando, con lo que tardó cada uno.</p>
        <ol v-else>
          <li v-for="order in delivered" :key="order.id">
            <span class="done-room">{{ roomLabel(order) }}</span>
            <span class="done-items">{{ order.items.map((i) => `${i.quantity} ${i.name}`).join(', ') }}</span>
            <span class="done-time">{{ formatClock(order.deliveredAt) }}<small>{{ prepTime(order) }}</small></span>
          </li>
        </ol>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.kitchen {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.stats {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 16px 18px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
}

.stat span {
  color: var(--ink-2);
  font-size: 13px;
}

.stat strong {
  font-size: 30px;
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.stat.danger {
  border-color: color-mix(in srgb, var(--danger) 60%, var(--line));
}

.stat.danger strong {
  color: var(--danger);
}

.sound-band {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
  border: 1px solid color-mix(in srgb, var(--alert) 50%, var(--line));
  border-radius: 14px;
  background: color-mix(in srgb, var(--alert) 10%, var(--surface));
}

.sound-band p {
  margin: 0;
  color: var(--ink-2);
}

.sound-band strong {
  color: var(--ink);
}

.sound-band .btn {
  height: 44px;
}

.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
  margin: 0;
  color: var(--ink-2);
  font-size: 14px;
}

.dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: -8px;
  border-radius: 50%;
}

.dot.ok {
  background: var(--ok);
}

.dot.warn {
  background: var(--alert);
}

.dot.late {
  background: var(--danger);
}

.sound-on {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 600;
}

.indicators {
  display: flex;
  gap: 16px;
}

.sound-on.off i {
  background: var(--alert);
}

.sound-on i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ok);
}

.kitchen-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 20px;
  align-items: start;
}

.columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  align-items: start;
}

.column {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 19px;
}

.count {
  padding: 0 10px;
  border-radius: 999px;
  background: var(--surface-2);
  color: var(--ink-2);
  font-size: 14px;
}

.clear {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
  color: var(--ink-2);
}

.clear span {
  display: grid;
  flex: none;
  width: 30px;
  height: 30px;
  place-items: center;
  border-radius: 50%;
  background: color-mix(in srgb, var(--ok) 16%, transparent);
  color: var(--ok);
  font-weight: 900;
}

.tickets {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 12px;
}

.ticket {
  --tone: var(--ok);
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--line);
  border-top: 6px solid var(--tone);
  border-radius: 14px;
  background: var(--surface);
}

.ticket.warn {
  --tone: var(--alert);
}

.ticket.late {
  --tone: var(--danger);
}

.ticket.fresh {
  animation: arrive 1.2s ease-out 3;
}

@keyframes arrive {
  0% {
    box-shadow: 0 0 0 0 var(--crimson-ring);
  }
  100% {
    box-shadow: 0 0 0 14px transparent;
  }
}

.ticket header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px dashed var(--line);
}

.room {
  display: flex;
  flex-direction: column;
  font-size: 34px;
  font-weight: 800;
  line-height: 1;
}

.room small {
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 600;
}

.clock {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  text-align: right;
}

.clock strong {
  color: var(--tone);
  font-size: 22px;
  font-variant-numeric: tabular-nums;
}

.clock small {
  color: var(--ink-2);
  font-size: 12px;
}

.ticket ul {
  flex: 1;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 17px;
}

.ticket li {
  padding: 3px 0;
}

.ticket li b {
  display: inline-block;
  min-width: 26px;
  color: var(--coral);
}

.origin {
  margin: 0;
  color: var(--ink-2);
  font-size: 12px;
}

.ticket .btn {
  height: 52px;
  font-size: 16px;
}

.done {
  position: sticky;
  top: 90px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.done p {
  margin: 0;
}

.done ol {
  max-height: calc(100vh - 220px);
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
  scrollbar-width: thin;
}

.done li {
  display: grid;
  grid-template-columns: 46px 1fr auto;
  gap: 10px;
  align-items: center;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}

.done li:last-child {
  border-bottom: none;
}

.done-room {
  font-size: 17px;
  font-weight: 800;
}

.done-items {
  color: var(--ink-2);
  font-size: 13px;
}

.done-time {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
}

.done-time small {
  color: var(--ink-2);
  font-weight: 500;
}

@media (max-width: 1180px) {
  .kitchen-layout {
    grid-template-columns: 1fr;
  }

  .done {
    position: static;
  }

  .done ol {
    max-height: none;
  }
}

@media (max-width: 760px) {
  .stats {
    grid-template-columns: repeat(2, 1fr);
  }

  .columns {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ticket.fresh {
    animation: none;
    box-shadow: 0 0 0 3px var(--crimson-ring);
  }
}
</style>
