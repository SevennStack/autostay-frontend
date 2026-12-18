<script setup>
import { formatQ } from '@/utils/money'
import { formatClock, formatMinutes, minutesSince } from '@/utils/time'

const props = defineProps({
  order: { type: Object, required: true },
  now: { type: Number, default: () => Date.now() },
})

function meta() {
  const o = props.order
  let when = `Pedido ${o.id} a las ${formatClock(o.orderedAt)}`
  if (['PENDING', 'PREPARING'].includes(o.status)) when += `, hace ${formatMinutes(minutesSince(o.orderedAt, props.now))}`
  else if (o.deliveredAt) when += `, entregado a las ${formatClock(o.deliveredAt)}`
  const from = o.origin === 'ROOM' ? 'Desde la habitación' : 'Desde recepción'
  return `${when}. ${from}, ${formatQ(o.total)}.`
}

const STATUS = {
  PENDING: { label: 'Pendiente', tag: 'tag-info' },
  PREPARING: { label: 'En preparación', tag: 'tag-warn' },
  DELIVERED: { label: 'Entregado', tag: 'tag-ok' },
  CANCELLED: { label: 'Anulado', tag: '' },
}
</script>

<template>
  <article class="order" :class="order.status.toLowerCase()">
    <header>
      <span class="room">{{ order.roomNumber ? `Hab. ${order.roomNumber}` : `Estancia ${order.stayId}` }}</span>
      <span class="tag" :class="STATUS[order.status].tag">{{ STATUS[order.status].label }}</span>
    </header>
    <ul>
      <li v-for="item in order.items" :key="item.productId">
        <strong>{{ item.quantity }}×</strong> {{ item.name }}
      </li>
    </ul>
    <p class="meta">{{ meta() }}</p>
    <div v-if="$slots.default" class="actions">
      <slot />
    </div>
  </article>
</template>

<style scoped>
.order {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
}

.order.cancelled {
  opacity: 0.6;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.room {
  font-size: 18px;
  font-weight: 800;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 15px;
}

.meta {
  margin: 0;
  color: var(--ink-2);
  font-size: 13px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.actions :deep(.btn) {
  height: 42px;
  padding: 0 16px;
  font-size: 15px;
}
</style>
