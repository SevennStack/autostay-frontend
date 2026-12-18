<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import OrderCard from './OrderCard.vue'
import { getOrders, updateOrderStatus } from '@/api/orders'
import { errorCode } from '@/api/http'

const ERRORS = {
  invalid_order_status: 'Ese pedido ya cambió de estado. La lista se actualizó.',
  invalid_order_transition: 'Ese pedido ya cambió de estado. La lista se actualizó.',
  order_state_changed: 'Ese pedido ya cambió de estado. La lista se actualizó.',
  order_not_found: 'Ese pedido ya no existe.',
  network_error: 'No hay conexión con el servidor.',
}

const orders = ref([])
const loading = ref(true)
const message = ref({ type: '', text: '' })
const working = ref(null)
const now = ref(Date.now())

const pending = computed(() => orders.value.filter((o) => o.status === 'PENDING').reverse())
const preparing = computed(() => orders.value.filter((o) => o.status === 'PREPARING').reverse())

async function load() {
  try {
    orders.value = (await getOrders({ status: 'PENDING,PREPARING', size: 100 })).content
  } catch (e) {
    message.value = { type: 'error', text: `No se pudieron cargar los pedidos (${errorCode(e)}).` }
  } finally {
    loading.value = false
    now.value = Date.now()
  }
}

// La cola se actualiza sola para ver los pedidos nuevos sin recargar
let timer = null
onMounted(() => {
  load()
  timer = setInterval(load, 15_000)
})
onBeforeUnmount(() => clearInterval(timer))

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
          ? `Pedido ${order.id} entregado. Quedó bajo el mínimo: ${alerts.map((a) => `${a.productName} (${a.stock} de ${a.minimumStock})`).join(', ')}.`
          : `Pedido ${order.id} entregado por el pasaplatos.`,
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
</script>

<template>
  <div class="kitchen">
    <p v-if="message.text" class="notice" :class="`notice-${message.type}`" role="status">{{ message.text }}</p>

    <p v-if="loading" class="empty-state">Cargando pedidos…</p>

    <div v-else class="columns">
      <section>
        <h2>Pendientes <span class="count">{{ pending.length }}</span></h2>
        <p v-if="!pending.length" class="empty-state">Sin pedidos nuevos.</p>
        <OrderCard v-for="order in pending" :key="order.id" :order="order" :now="now">
          <button type="button" class="btn btn-primary" :disabled="working === order.id" @click="advance(order, 'PREPARING')">
            Empezar a preparar
          </button>
        </OrderCard>
      </section>

      <section>
        <h2>En preparación <span class="count">{{ preparing.length }}</span></h2>
        <p v-if="!preparing.length" class="empty-state">Nada en preparación.</p>
        <OrderCard v-for="order in preparing" :key="order.id" :order="order" :now="now">
          <button type="button" class="btn btn-primary" :disabled="working === order.id" @click="advance(order, 'DELIVERED')">
            Entregado por el pasaplatos
          </button>
        </OrderCard>
      </section>
    </div>
  </div>
</template>

<style scoped>
.kitchen {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  align-items: start;
}

.columns section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 19px;
}

.count {
  padding: 0 9px;
  border-radius: 999px;
  background: var(--surface-2);
  color: var(--ink-2);
  font-size: 14px;
}

@media (max-width: 760px) {
  .columns {
    grid-template-columns: 1fr;
  }
}
</style>
