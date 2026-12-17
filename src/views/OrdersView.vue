<script setup>
import { computed, onMounted, ref } from 'vue'
import KitchenBoard from '@/components/orders/KitchenBoard.vue'
import NewOrderPanel from '@/components/orders/NewOrderPanel.vue'
import OrderCard from '@/components/orders/OrderCard.vue'
import { ORDERS_CONNECTED, cancelOrder, getOrders } from '@/api/orders'
import { errorCode } from '@/api/http'
import { ROLES } from '@/config/roles'
import { useAuthStore } from '@/stores/auth'

const ERRORS = {
  order_already_delivered: 'Ese pedido ya se entregó: no se puede anular.',
  network_error: 'No hay conexión con el servidor.',
}

// Cocina ve la cola de preparación; recepción carga pedidos y sigue su estado
const auth = useAuthStore()
const isKitchen = computed(() => auth.role === ROLES.KITCHEN)

const orders = ref([])
const message = ref({ type: '', text: '' })

async function loadOrders() {
  try {
    orders.value = (await getOrders({ size: 30 })).content
  } catch (e) {
    message.value = { type: 'error', text: `No se pudieron cargar los pedidos (${errorCode(e)}).` }
  }
}

onMounted(() => {
  if (!isKitchen.value) loadOrders()
})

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
      <NewOrderPanel @created="onCreated" />

      <section class="recent">
        <h2>Últimos pedidos</h2>
        <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
          {{ message.text }}
        </p>
        <p v-if="!orders.length" class="empty-state">Todavía no hay pedidos.</p>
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
      </section>
    </div>
  </section>
</template>

<style scoped>
.reception {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.recent {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.recent h2 {
  font-size: 20px;
}

@media (max-width: 900px) {
  .reception {
    grid-template-columns: 1fr;
  }
}
</style>
