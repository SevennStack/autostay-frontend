<script setup>
import { computed } from 'vue'
import { ROOM_STATUS } from '@/config/rooms'

const props = defineProps({
  room: { type: Object, required: true },
})

defineEmits(['select'])

const status = computed(() =>
  props.room.active
    ? (ROOM_STATUS[props.room.status] ?? { label: props.room.status, color: 'var(--ink-2)' })
    : { label: 'Inactiva', color: 'var(--ink-2)' },
)
</script>

<template>
  <button
    type="button"
    class="card"
    :class="{ inactive: !room.active }"
    :style="{ '--status': status.color }"
    :aria-label="`Editar habitación ${room.number}`"
    @click="$emit('select', room)"
  >
    <span class="top">
      <span class="number">{{ room.number }}</span>
      <span class="status">{{ status.label }}</span>
    </span>
    <span class="type">{{ room.roomType }}</span>
    <span class="garage">Garaje {{ room.garageNumber }}</span>
    <span v-if="room.maintenanceNote && room.active" class="note">{{ room.maintenanceNote }}</span>
    <span class="edit">Editar</span>
  </button>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 100%;
  padding: 14px 16px 16px;
  border: 1px solid var(--line);
  border-top: 3px solid var(--status);
  border-radius: 14px;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.card:hover {
  background: var(--surface-2);
}

.card:hover .edit {
  color: var(--coral);
}

.card:focus-visible {
  outline: none;
  box-shadow: 0 0 0 4px var(--crimson-ring);
}

.inactive {
  opacity: 0.55;
}

.top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 2px;
}

.number {
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.status {
  color: var(--status);
  font-size: 13px;
  font-weight: 700;
}

.type {
  font-size: 14px;
  font-weight: 600;
}

.garage,
.note {
  color: var(--ink-2);
  font-size: 13px;
}

.edit {
  margin-top: 8px;
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 600;
}
</style>
