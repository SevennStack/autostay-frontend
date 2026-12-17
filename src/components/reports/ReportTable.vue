<script setup>
import { computed } from 'vue'

// columns: [{ key, label, format?, numeric? }]. barKey dibuja una barra proporcional al valor
const props = defineProps({
  title: { type: String, default: '' },
  columns: { type: Array, required: true },
  rows: { type: Array, required: true },
  barKey: { type: String, default: '' },
})

const max = computed(() => (props.barKey ? Math.max(...props.rows.map((r) => Number(r[props.barKey]) || 0), 1) : 1))

function cell(column, row) {
  const value = row[column.key]
  return column.format ? column.format(value, row) : value
}
</script>

<template>
  <section class="report-table">
    <h3 v-if="title">{{ title }}</h3>
    <p v-if="!rows.length" class="empty-state">Sin datos para este filtro.</p>
    <div v-else class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th v-for="c in columns" :key="c.key" :class="{ num: c.numeric }">{{ c.label }}</th>
            <th v-if="barKey" class="bar-col"><span class="sr-only">Proporción</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in rows" :key="index">
            <td v-for="c in columns" :key="c.key" :class="{ num: c.numeric }">{{ cell(c, row) }}</td>
            <td v-if="barKey" class="bar-col" aria-hidden="true">
              <span class="bar" :style="{ width: `${(Number(row[barKey]) / max) * 100}%` }"></span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.report-table {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

h3 {
  font-size: 17px;
}

.bar-col {
  width: 28%;
  min-width: 120px;
}

.bar {
  display: block;
  height: 10px;
  border-radius: 999px;
  background: var(--passion);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}

@media print {
  .bar {
    background: #b8125a;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
}
</style>
