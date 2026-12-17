<script setup>
import { computed } from 'vue'
import { ROOM_STATUS, SHIFT_LABELS } from '@/config/rooms'
import { roomTiming } from '@/utils/roomTiming'

const props = defineProps({
  room: { type: Object, required: true },
  now: { type: Number, required: true },
})

defineEmits(['select'])

const status = computed(() => ROOM_STATUS[props.room.status] ?? { label: props.room.status, color: 'var(--ink-2)' })

const detail = computed(() => {
  const { room } = props
  switch (room.status) {
    case 'OCCUPIED':
      if (!room.stay) return 'Estancia en curso'
      // el tablero no trae la placa: solo hace falta el turno (datos mínimos del cliente)
      return [room.stay.plate, `Turno de ${(SHIFT_LABELS[room.stay.shiftCode] ?? room.stay.shiftCode).toLowerCase()}`]
        .filter(Boolean)
        .join(', ')
    case 'RESERVED':
      return 'Reserva pendiente de llegada'
    case 'CLEANING':
      if (room.cleaning?.status === 'IN_PROGRESS') return `${room.housekeeper ?? 'Camarera'} limpiando`
      return room.housekeeper ? `Asignada a ${room.housekeeper}` : 'Sin camarera asignada'
    case 'MAINTENANCE':
      return room.maintenanceNote ?? 'Fuera de servicio'
    default:
      return 'Lista para vender'
  }
})

const timing = computed(() => roomTiming(props.room, props.now))
</script>

<template>
  <button
    type="button"
    class="card"
    :class="`tone-${timing.tone}`"
    :style="{ '--status': status.color }"
    @click="$emit('select', room)"
  >
    <span class="top">
      <span class="number">{{ room.number }}</span>
      <span class="status">{{ status.label }}</span>
    </span>
    <span class="type">{{ room.roomType }}, garaje {{ room.garageNumber }}</span>
    <span class="detail">{{ detail }}</span>
    <span class="time">{{ timing.text }}</span>
  </button>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: 4px;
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

.card:focus-visible {
  outline: none;
  box-shadow: 0 0 0 4px var(--crimson-ring);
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
  color: var(--ink-2);
  font-size: 13px;
}

.detail {
  font-size: 14px;
}

.time {
  margin-top: 6px;
  color: var(--ink-2);
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.tone-warn .time {
  color: var(--alert);
}

.tone-danger {
  border-color: rgba(255, 107, 129, 0.45);
  border-top-color: var(--status);
}

.tone-danger .time {
  color: var(--danger);
}
</style>
