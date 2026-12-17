<script setup>
import { computed } from 'vue'

// Mapa de calor de check-ins por día de la semana y franja de dos horas
const props = defineProps({
  cells: { type: Array, required: true }, // [{ dayOfWeek: 1..7, startHour, checkIns }]
})

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const SLOTS = Array.from({ length: 12 }, (_, i) => i * 2)

const max = computed(() => Math.max(...props.cells.map((c) => c.checkIns), 1))

function value(day, hour) {
  return props.cells.find((c) => c.dayOfWeek === day && c.startHour === hour)?.checkIns ?? 0
}

const pad = (n) => String(n).padStart(2, '0')
</script>

<template>
  <div class="table-wrap">
    <table class="table heat">
      <caption class="sr-only">Check-ins por día y franja horaria</caption>
      <thead>
        <tr>
          <th>Día</th>
          <th v-for="hour in SLOTS" :key="hour" class="slot">{{ pad(hour) }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(day, index) in DAYS" :key="day">
          <th scope="row">{{ day }}</th>
          <td
            v-for="hour in SLOTS"
            :key="hour"
            class="slot"
            :style="{ '--level': value(index + 1, hour) / max }"
            :title="`${day} de ${pad(hour)}:00 a ${pad((hour + 2) % 24)}:00: ${value(index + 1, hour)} check-ins`"
          >
            {{ value(index + 1, hour) || '' }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <p class="legend">Cada columna es una franja de dos horas que empieza a la hora indicada. Más intenso, más entradas.</p>
</template>

<style scoped>
.heat th[scope='row'] {
  color: var(--ink);
  font-weight: 600;
}

.slot {
  width: 7%;
  padding: 10px 4px !important;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

td.slot {
  background: rgba(232, 51, 111, calc(var(--level) * 0.85));
  color: var(--ink);
  font-weight: 700;
}

.legend {
  margin: 8px 0 0;
  color: var(--ink-2);
  font-size: 13px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}

@media print {
  td.slot {
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
}
</style>
