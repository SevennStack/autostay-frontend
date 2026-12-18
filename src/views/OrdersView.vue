<script setup>
import { computed, onMounted, ref } from 'vue'
import KitchenBoard from '@/components/orders/KitchenBoard.vue'
import NewOrderPanel from '@/components/orders/NewOrderPanel.vue'
import OrderCard from '@/components/orders/OrderCard.vue'
import { ORDERS_CONNECTED, cancelOrder, getOrders, getStayOrders } from '@/api/orders'
import { getActiveStaysFromBoard } from '@/api/rooms'
import { errorCode } from '@/api/http'
import { ROLES } from '@/config/roles'
import { useAuthStore } from '@/stores/auth'
import { useKitchenSocket } from '@/composables/useKitchenSocket'

const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

const ERRORS = {
  order_already_delivered: 'Ese pedido ya se entregó: no se puede anular.',
  delivered_order_cannot_be_cancelled: 'Ese pedido ya se entregó: no se puede anular.',
  order_already_charged: 'Ese pedido ya se cobró en la salida.',
  invalid_order_transition: 'Ese pedido ya cambió de estado. La lista se actualizó.',
  network_error: 'No hay conexión con el servidor.',
}

// Cocina ve la cola de preparación; recepción carga pedidos y sigue su estado
const auth = useAuthStore()
const isKitchen = computed(() => auth.role === ROLES.KITCHEN)

const orders = ref([])
const message = ref({ type: '', text: '' })

// No hay un listado de pedidos de recepción: se juntan los de cada estancia activa
async function loadOrders() {
  try {
    if (useMocks) {
      orders.value = (await getOrders({ size: 30 })).content
      return
    }
    const stays = await getActiveStaysFromBoard()
    const perStay = await Promise.all(stays.map((s) => getStayOrders(s.id, s.roomNumber)))
    orders.value = perStay
      .flat()
      .sort((a, b) => b.orderedAt.localeCompare(a.orderedAt))
      .slice(0, 30)
  } catch (e) {
    message.value = { type: 'error', text: `No se pudieron cargar los pedidos (${errorCode(e)}).` }
  }
}

onMounted(() => {
  if (!isKitchen.value) loadOrders()
})

// Recepción ve al instante cuando cocina avanza o entrega un pedido (cocina usa su propio canal)
useKitchenSocket(
  ({ orderId }) => {
    if (orderId) loadOrders()
  },
  { enabled: !isKitchen.value },
)

function onCreated(order) {
  message.value = { type: 'ok', text: `Pedido ${order.id} cargado a la habitación ${order.roomNumber}.` }
  loadOrders()
}

async function cancel(order) {
  try {
    await cancelOrder(order.id, null)
    message.value = { type: 'ok', text: `Pedido ${order.id} anulado.` }
  } catch (e) {
    const code = errorCode(e)
    message.value = { type: 'error', text: ERRORS[code] ?? `No se pudo anular (${code}).` }
  } finally {
    loadOrders()
  }
}
</script>

<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h1>{{ isKitchen ? 'Pedidos pendientes' : 'Pedidos' }}</h1>
        <p class="page-sub">
          {{
            isKitchen
              ? 'Prepara y entrega por el pasaplatos. La cola se actualiza sola.'
              : 'Consumos cargados a la estancia; se cobran al salir.'
          }}
        </p>
      </div>
    </header>

    <p v-if="!ORDERS_CONNECTED" class="notice notice-warn">
      Vista previa con datos de ejemplo: el backend todavía no publica productos ni pedidos.
    </p>

    <KitchenBoard v-if="isKitchen" />

    <div v-else class="reception">
      <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
        {{ message.text }}
      </p>

      <NewOrderPanel @created="onCreated" />

      <section class="recent">
        <h2>Pedidos de las estancias activas <span class="count">{{ orders.length }}</span></h2>
        <p v-if="!orders.length" class="empty-state">Todavía no hay pedidos.</p>
        <div v-else class="recent-grid">
        <OrderCard v-for="order in orders" :key="order.id" :order="order">
          <button
            v-if="['PENDING', 'PREPARING'].includes(order.status)"
            type="button"
            class="text-btn danger"
            @click="cancel(order)"
          >
            Anular pedido
          </button>
        </OrderCard>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
.reception {
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.recent {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 24px;
  border-top: 1px solid var(--line);
}

.recent h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 20px;
}

.count {
  padding: 0 9px;
  border-radius: 999px;
  background: var(--surface-2);
  color: var(--ink-2);
  font-size: 14px;
}

.recent-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
  align-items: start;
}
</style>
