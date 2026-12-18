<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import PeakHoursGrid from '@/components/reports/PeakHoursGrid.vue'
import ReportTable from '@/components/reports/ReportTable.vue'
import { REPORTS_CONNECTED, getRankings, getReport } from '@/api/reports'
import { getBranches } from '@/api/catalogs'
import { errorCode } from '@/api/http'
import { formatQ } from '@/utils/money'
import { toLocalIso } from '@/utils/time'
import { downloadCsv } from '@/utils/csv'

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const number = (v) => Number(v).toLocaleString('es-GT')
const percent = (v) => `${Number(v).toLocaleString('es-GT', { maximumFractionDigits: 1 })} %`
const hours = (v) => `${Math.round(Number(v)).toLocaleString('es-GT')} h`
const minutes = (v) => `${Number(v).toLocaleString('es-GT', { maximumFractionDigits: 1 })} min`

// Cada reporte se arma con una o más tablas a partir de la respuesta del servidor
const REPORT_DEFS = {
  occupancy: {
    label: 'Ocupación',
    sections: (d) => [
      {
        title: 'Horas vendidas sobre horas disponibles',
        rows: d.rows,
        barKey: 'occupancyPercentage',
        columns: [
          { key: 'branchName', label: 'Sucursal' },
          { key: 'roomType', label: 'Tipo' },
          { key: 'soldHours', label: 'Horas vendidas', numeric: true, format: hours },
          { key: 'availableHours', label: 'Horas disponibles', numeric: true, format: hours },
          { key: 'occupancyPercentage', label: 'Ocupación', numeric: true, format: percent },
        ],
      },
    ],
  },
  revenue: {
    label: 'Ingresos',
    sections: (d) => [
      { title: 'Por turno de personal', rows: d.byStaffShift, barKey: 'amount', columns: [{ key: 'staffShift', label: 'Turno' }, { key: 'amount', label: 'Ingresos', numeric: true, format: formatQ }] },
      { title: 'Por sucursal', rows: d.byBranch, barKey: 'amount', columns: [{ key: 'branchName', label: 'Sucursal' }, { key: 'amount', label: 'Ingresos', numeric: true, format: formatQ }] },
      { title: 'Por método de pago', rows: d.byPaymentMethod, barKey: 'amount', columns: [{ key: 'method', label: 'Método' }, { key: 'amount', label: 'Ingresos', numeric: true, format: formatQ }] },
    ],
  },
  rotation: {
    label: 'Rotación',
    sections: (d) => [
      {
        title: 'Promedio de estancias por habitación al día',
        rows: d.rows,
        barKey: 'staysPerRoomPerDay',
        columns: [
          { key: 'branchName', label: 'Sucursal' },
          { key: 'roomType', label: 'Tipo' },
          { key: 'rooms', label: 'Habitaciones', numeric: true },
          { key: 'stays', label: 'Estancias', numeric: true, format: number },
          { key: 'staysPerRoomPerDay', label: 'Por habitación al día', numeric: true, format: (v) => Number(v).toFixed(2) },
        ],
      },
    ],
  },
  'peak-hours': {
    label: 'Horas pico',
    csv: (d) => ({
      columns: [{ key: 'day', label: 'Día' }, { key: 'slot', label: 'Franja' }, { key: 'checkIns', label: 'Check-ins' }],
      rows: d.cells.map((c) => ({
        day: DAYS[c.dayOfWeek - 1],
        slot: `${String(c.startHour).padStart(2, '0')}:00`,
        checkIns: c.checkIns,
      })),
    }),
  },
  'cleaning-times': {
    label: 'Limpieza',
    sections: (d) => [
      {
        title: 'Tiempo promedio por camarera',
        rows: d.byHousekeeper,
        barKey: 'averageMinutes',
        columns: [{ key: 'housekeeperName', label: 'Camarera' }, { key: 'tasks', label: 'Limpiezas', numeric: true }, { key: 'averageMinutes', label: 'Promedio', numeric: true, format: minutes }],
      },
      {
        title: 'Tiempo promedio por tipo de habitación',
        rows: d.byRoomType,
        barKey: 'averageMinutes',
        columns: [{ key: 'roomType', label: 'Tipo' }, { key: 'tasks', label: 'Limpiezas', numeric: true }, { key: 'averageMinutes', label: 'Promedio', numeric: true, format: minutes }],
      },
    ],
  },
  consumption: {
    label: 'Consumos',
    sections: (d) => [
      {
        title: 'Productos más vendidos',
        rows: d.topProducts,
        barKey: 'quantity',
        columns: [{ key: 'productName', label: 'Producto' }, { key: 'quantity', label: 'Unidades', numeric: true, format: number }, { key: 'amount', label: 'Ventas', numeric: true, format: formatQ }],
      },
      {
        title: 'Alertas de stock mínimo abiertas',
        rows: d.stockAlerts,
        columns: [{ key: 'branchName', label: 'Sucursal' }, { key: 'productName', label: 'Producto' }, { key: 'stock', label: 'Existencia', numeric: true }, { key: 'minimumStock', label: 'Mínimo', numeric: true }],
      },
    ],
  },
}

const today = new Date()
const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1)

const branches = ref([])
const filters = reactive({ branchId: '', from: toLocalIso(firstOfMonth).slice(0, 10), to: toLocalIso(today).slice(0, 10) })
const tab = ref('occupancy')
const report = ref(null)
const rankings = ref(null)
const loading = ref(false)
const summary = ref(null) // totales del periodo para los recuadros de arriba
const error = ref('')

const def = computed(() => REPORT_DEFS[tab.value])
const sections = computed(() => (report.value && def.value.sections ? def.value.sections(report.value) : []))
const branchLabel = computed(() => branches.value.find((b) => b.id === filters.branchId)?.name ?? 'Todas las sucursales')

const sum = (rows, key) => (rows ?? []).reduce((total, row) => total + Number(row[key] || 0), 0)

// Ingresos, ocupación, estancias y ticket promedio del periodo y la sucursal elegidos
async function loadSummary() {
  const params = { branchId: filters.branchId, from: filters.from, to: filters.to }
  try {
    const [occupancy, revenue, rotation] = await Promise.all([
      getReport('occupancy', params),
      getReport('revenue', params),
      getReport('rotation', params),
    ])
    const income = sum(revenue.byBranch, 'amount')
    const sold = sum(occupancy.rows, 'soldHours')
    const available = sum(occupancy.rows, 'availableHours')
    const stays = sum(rotation.rows, 'stays')
    summary.value = {
      income,
      occupancy: available ? (sold / available) * 100 : null,
      sold,
      stays,
      ticket: stays ? income / stays : null,
    }
  } catch {
    summary.value = null
  }
}

async function load() {
  if (filters.from > filters.to) {
    error.value = 'La fecha inicial no puede ser posterior a la final.'
    return
  }
  error.value = ''
  loading.value = true
  const params = { branchId: filters.branchId, from: filters.from, to: filters.to }
  try {
    const [data, ranking] = await Promise.all([getReport(tab.value, params), getRankings(params)])
    report.value = data
    rankings.value = ranking
  } catch (e) {
    const code = errorCode(e)
    error.value = code === 'forbidden' ? 'Solo gerencia puede ver los reportes.' : `No se pudo generar el reporte (${code}).`
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  try {
    branches.value = await getBranches()
  } catch {
    // sin la lista se consulta igual para todas las sucursales
  }
  load()
  loadSummary()
})

watch(tab, () => {
  report.value = null
  load()
})

watch([() => filters.branchId, () => filters.from, () => filters.to], () => {
  report.value = null
  if (filters.from > filters.to) {
    error.value = 'La fecha inicial no puede ser posterior a la final.'
    return
  }
  load()
  loadSummary()
})

function exportCsv() {
  const name = `${def.value.label.toLowerCase().replaceAll(' ', '-')}_${filters.from}_${filters.to}.csv`
  if (def.value.csv) {
    const { columns, rows } = def.value.csv(report.value)
    downloadCsv(name, columns, rows)
    return
  }
  // varias tablas en un solo archivo, con la sección como primera columna
  const columns = [{ key: 'section', label: 'Sección' }]
  const rows = []
  for (const section of sections.value) {
    for (const c of section.columns) if (!columns.some((x) => x.key === c.key)) columns.push({ key: c.key, label: c.label })
    for (const row of section.rows) rows.push({ section: section.title, ...row })
  }
  downloadCsv(name, columns, rows)
}

// El PDF sale del diálogo de impresión del navegador ("Guardar como PDF")
function exportPdf() {
  window.print()
}
</script>

<template>
  <section class="page reports">
    <header class="page-head">
      <div>
        <h1>Reportes</h1>
        <p class="page-sub">Calculados por el servidor con los datos de la base, por sucursal y rango de fechas.</p>
      </div>
      <div class="exports no-print">
        <button type="button" class="btn btn-secondary" :disabled="!report" @click="exportCsv">Exportar CSV</button>
        <button type="button" class="btn btn-secondary" :disabled="!report" @click="exportPdf">Exportar PDF</button>
      </div>
    </header>

    <p v-if="!REPORTS_CONNECTED" class="notice notice-warn no-print">
      Vista previa con datos de ejemplo: el backend todavía no publica los reportes. Las sucursales sí son reales.
    </p>

    <div class="toolbar no-print">
      <select v-model="filters.branchId" class="input" aria-label="Sucursal">
        <option value="">Todas las sucursales</option>
        <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}</option>
      </select>
      <label class="date">
        Desde
        <input v-model="filters.from" class="input" type="date" :max="filters.to" />
      </label>
      <label class="date">
        Hasta
        <input v-model="filters.to" class="input" type="date" :min="filters.from" />
      </label>
    </div>

    <p class="print-only">{{ branchLabel }}, del {{ filters.from }} al {{ filters.to }}.</p>

    <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>

    <section v-if="summary" class="kpis">
      <div class="kpi main">
        <span>Ingresos del periodo</span>
        <strong>{{ formatQ(summary.income) }}</strong>
        <small>{{ branchLabel }}</small>
      </div>
      <div class="kpi">
        <span>Ocupación</span>
        <strong>{{ summary.occupancy === null ? '—' : percent(summary.occupancy) }}</strong>
        <small>{{ hours(summary.sold) }} vendidas</small>
      </div>
      <div class="kpi">
        <span>Estancias</span>
        <strong>{{ number(summary.stays) }}</strong>
      </div>
      <div class="kpi">
        <span>Ticket promedio</span>
        <strong>{{ summary.ticket === null ? '—' : formatQ(summary.ticket) }}</strong>
        <small>por estancia</small>
      </div>
    </section>

    <!-- Clasificaciones del panel -->
    <section v-if="rankings" class="rankings">
      <article class="panel">
        <h2>Habitaciones más rentables</h2>
        <ol>
          <li v-for="(r, i) in rankings.topRooms" :key="`${r.branchName}-${r.roomNumber}`">
            <span class="pos">{{ i + 1 }}</span>
            <span class="who">{{ r.roomNumber }} <small>{{ r.roomType }}, {{ r.branchName }}</small></span>
            <strong>{{ formatQ(r.revenue) }}</strong>
          </li>
        </ol>
      </article>
      <article class="panel">
        <h2>Horarios con más entradas</h2>
        <ol>
          <li v-for="(h, i) in rankings.topHours" :key="h.label">
            <span class="pos">{{ i + 1 }}</span>
            <span class="who">{{ h.label }}</span>
            <strong>{{ h.checkIns }}</strong>
          </li>
        </ol>
      </article>
      <article class="panel">
        <h2>Mejor cuadre de caja <small>diferencia acumulada</small></h2>
        <ol>
          <li v-for="(c, i) in rankings.topCashiers" :key="c.cashierName">
            <span class="pos">{{ i + 1 }}</span>
            <span class="who">{{ c.cashierName }} <small>{{ c.closings }} cierres</small></span>
            <strong>{{ formatQ(c.accumulatedDifference) }}</strong>
          </li>
        </ol>
      </article>
    </section>

    <nav class="tab-bar no-print" aria-label="Reportes">
      <button v-for="(d, id) in REPORT_DEFS" :key="id" type="button" :class="{ active: tab === id }" @click="tab = id">
        {{ d.label }}
      </button>
    </nav>

    <h2 class="print-only">{{ def.label }}</h2>

    <p v-if="loading && !report" class="empty-state">Generando el reporte…</p>
    <template v-else-if="report">
      <PeakHoursGrid v-if="tab === 'peak-hours'" :cells="report.cells" />
      <ReportTable
        v-for="section in sections"
        v-else
        :key="section.title"
        :title="section.title"
        :columns="section.columns"
        :rows="section.rows"
        :bar-key="section.barKey"
      />
    </template>
  </section>
</template>

<style scoped>
.exports {
  display: flex;
  gap: 10px;
}

.exports .btn {
  height: 44px;
}

.date {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--ink-2);
  font-size: 14px;
  font-weight: 600;
}

.rankings {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.rankings .panel {
  padding: 20px;
}

.rankings h2 {
  margin-bottom: 12px;
  font-size: 16px;
}

.rankings h2 small {
  display: block;
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 500;
}

.rankings ol {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rankings li {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.pos {
  width: 18px;
  color: var(--coral);
  font-weight: 800;
}

.who {
  flex: 1;
  min-width: 0;
}

.rankings li strong {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.rankings small {
  display: block;
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 500;
}

.print-only {
  display: none;
}

@media (max-width: 960px) {
  .rankings {
    grid-template-columns: 1fr;
  }
}

@media print {
  .print-only {
    display: block;
    margin: 0;
  }

  .rankings {
    grid-template-columns: repeat(3, 1fr);
  }
}
.kpis {
  display: grid;
  grid-template-columns: 1.4fr repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.kpi {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 18px 20px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
}

.kpi span {
  color: var(--ink-2);
  font-size: 13px;
}

.kpi strong {
  font-size: 28px;
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.kpi small {
  color: var(--ink-2);
  font-size: 12px;
}

.kpi.main {
  border-color: color-mix(in srgb, var(--crimson) 50%, var(--line));
  background: linear-gradient(150deg, var(--crimson-soft), var(--surface) 70%);
}

.kpi.main strong {
  font-size: 34px;
}

@media (max-width: 900px) {
  .kpis {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media print {
  .kpis {
    grid-template-columns: repeat(4, 1fr);
  }
}
</style>
