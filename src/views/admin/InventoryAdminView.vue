<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import AppPagination from '@/components/AppPagination.vue'
import StockMovementDialog from '@/components/admin/StockMovementDialog.vue'
import InventoryProductDialog from '@/components/admin/InventoryProductDialog.vue'
import { ADJUSTMENTS_CONNECTED, INVENTORY_CONNECTED, getInventory, getMovements, getStockAlerts } from '@/api/inventory'
import { getBranches } from '@/api/catalogs'
import { PRODUCTS_CONNECTED } from '@/api/products'
import { errorCode } from '@/api/http'

const TABS = [
  { id: 'stock', label: 'Existencias' },
  { id: 'movements', label: 'Movimientos' },
  { id: 'alerts', label: 'Alertas' },
]
const MOVEMENT_TYPES = { ENTRY: 'Entrada', EXIT: 'Salida por pedido', ADJUSTMENT: 'Ajuste' }

const branches = ref([])
const branchId = ref(null)
const tab = ref('stock')
const message = ref({ type: '', text: '' })

const items = ref([])
const search = ref('')
const onlyLow = ref(false)
const loading = ref(true)

const movements = ref([])
const movementInfo = ref({ page: 0, totalPages: 1, totalElements: 0 })
const movementPage = ref(0)
const movementType = ref('')

const alerts = ref([])
const openAlerts = computed(() => alerts.value.filter((a) => !a.resolved).length)

const dialog = ref({ open: false, mode: 'ENTRY', item: null })
const addOpen = ref(false)
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

const filtered = computed(() => {
  const text = search.value.trim().toLowerCase()
  return items.value.filter((i) => (!text || i.productName.toLowerCase().includes(text)) && (!onlyLow.value || i.belowMinimum))
})

async function loadStock() {
  loading.value = true
  try {
    items.value = await getInventory({ branchId: branchId.value })
  } catch (e) {
    message.value = { type: 'error', text: `No se pudo cargar el inventario (${errorCode(e)}).` }
  } finally {
    loading.value = false
  }
}

async function loadMovements() {
  try {
    const result = await getMovements({ branchId: branchId.value, type: movementType.value, page: movementPage.value, size: 20 })
    movements.value = result.content
    movementInfo.value = result
  } catch (e) {
    message.value = { type: 'error', text: `No se pudieron cargar los movimientos (${errorCode(e)}).` }
  }
}

async function loadAlerts() {
  try {
    alerts.value = await getStockAlerts({ branchId: branchId.value })
  } catch (e) {
    message.value = { type: 'error', text: `No se pudieron cargar las alertas (${errorCode(e)}).` }
  }
}

function loadAll() {
  loadStock()
  loadMovements()
  loadAlerts()
}

onMounted(async () => {
  try {
    branches.value = await getBranches()
    branchId.value = branches.value[0]?.id ?? null
  } catch (e) {
    message.value = { type: 'error', text: `No se pudieron cargar las sucursales (${errorCode(e)}).` }
    loading.value = false
  }
})

watch(branchId, (value) => value && loadAll())
watch(movementType, () => {
  movementPage.value = 0
  loadMovements()
})

function changeMovementPage(value) {
  movementPage.value = value
  loadMovements()
}

function openDialog(mode, item) {
  dialog.value = { open: true, mode, item }
}

function onSaved(item, mode) {
  dialog.value.open = false
  const done = { ENTRY: 'Entrada registrada', ADJUSTMENT: 'Ajuste registrado', MINIMUM: 'Mínimo actualizado' }[mode]
  message.value = {
    type: item.belowMinimum ? 'warn' : 'ok',
    text: `${done} para ${item.productName}: existencia ${item.stock}, mínimo ${item.minimumStock}.${item.belowMinimum ? ' Sigue bajo el mínimo.' : ''}`,
  }
  loadAll()
}

function onAdded(item) {
  addOpen.value = false
  message.value = { type: 'ok', text: `${item.productName} agregado con existencia 0. Registra su primera entrada.` }
  loadAll()
}

function formatDate(iso) {
  return new Date(iso).toLocaleString('es-GT', { dateStyle: 'short', timeStyle: 'short', hour12: false })
}
</script>

<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h1>Inventario</h1>
        <p class="page-sub">Existencias por sucursal, entradas y alertas de stock mínimo.</p>
      </div>
      <div class="head-actions">
        <select v-model="branchId" class="input branch" aria-label="Sucursal">
          <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
        <button
          v-if="PRODUCTS_CONNECTED || useMocks"
          type="button"
          class="btn btn-primary"
          :disabled="!branchId"
          @click="addOpen = true"
        >
          Agregar producto
        </button>
      </div>
    </header>

    <p v-if="!INVENTORY_CONNECTED" class="notice notice-warn">
      Vista previa con datos de ejemplo: el backend todavía no publica el inventario. Las sucursales sí son reales.
    </p>

    <nav class="tab-bar" aria-label="Secciones del inventario">
      <button v-for="t in TABS" :key="t.id" type="button" :class="{ active: tab === t.id }" @click="tab = t.id">
        {{ t.label }}
        <span v-if="t.id === 'alerts' && openAlerts" class="tag tag-danger">{{ openAlerts }}</span>
      </button>
    </nav>

    <p v-if="message.text" class="notice" :class="`notice-${message.type}`" role="status">{{ message.text }}</p>

    <!-- Existencias -->
    <template v-if="tab === 'stock'">
      <div class="toolbar">
        <input v-model="search" class="input" type="search" placeholder="Buscar producto" aria-label="Buscar producto" />
        <label class="check">
          <input v-model="onlyLow" type="checkbox" />
          Solo bajo el mínimo
        </label>
      </div>

      <p v-if="loading" class="empty-state">Cargando existencias…</p>
      <p v-else-if="!items.length" class="empty-state">
        Esta sucursal todavía no tiene productos en inventario.
        {{ PRODUCTS_CONNECTED || useMocks ? 'Usa "Agregar producto" para empezar.' : 'Se podrán agregar cuando el backend publique el catálogo de productos.' }}
      </p>
      <p v-else-if="!filtered.length" class="empty-state">No hay productos con este filtro.</p>

      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Producto</th>
              <th>Categoría</th>
              <th class="num">Existencia</th>
              <th class="num">Mínimo</th>
              <th>Estado</th>
              <th><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in filtered" :key="item.productId" :class="{ low: item.belowMinimum }">
              <td class="name">
                {{ item.productName }}
                <span v-if="!item.productActive" class="muted">(inactivo)</span>
              </td>
              <td>{{ item.categoryName || '—' }}</td>
              <td class="num stock">{{ item.stock }}</td>
              <td class="num">{{ item.minimumStock }}</td>
              <td>
                <span class="tag" :class="item.belowMinimum ? 'tag-danger' : 'tag-ok'">
                  {{ item.belowMinimum ? 'Bajo el mínimo' : 'Suficiente' }}
                </span>
              </td>
              <td class="actions">
                <button type="button" class="text-btn" @click="openDialog('ENTRY', item)">Entrada</button>
                <button
                  v-if="ADJUSTMENTS_CONNECTED || useMocks"
                  type="button"
                  class="text-btn"
                  @click="openDialog('ADJUSTMENT', item)"
                >
                  Ajustar
                </button>
                <button type="button" class="text-btn" @click="openDialog('MINIMUM', item)">Mínimo</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- Movimientos -->
    <template v-else-if="tab === 'movements'">
      <div class="toolbar">
        <select v-model="movementType" class="input" aria-label="Tipo de movimiento">
          <option value="">Todos los movimientos</option>
          <option v-for="(label, id) in MOVEMENT_TYPES" :key="id" :value="id">{{ label }}</option>
        </select>
      </div>
      <p v-if="!movements.length" class="empty-state">No hay movimientos registrados.</p>
      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Producto</th>
              <th>Tipo</th>
              <th class="num">Cantidad</th>
              <th>Nota</th>
              <th>Usuario</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in movements" :key="m.id">
              <td>{{ formatDate(m.movedAt) }}</td>
              <td>{{ m.productName }}</td>
              <td>{{ MOVEMENT_TYPES[m.type] }}</td>
              <td class="num" :class="m.quantity < 0 ? 'out' : 'in'">{{ m.quantity > 0 ? `+${m.quantity}` : m.quantity }}</td>
              <td class="muted">{{ m.note ?? '—' }}</td>
              <td>{{ m.userName }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <AppPagination
        :page="movementInfo.page"
        :total-pages="movementInfo.totalPages"
        :total-elements="movementInfo.totalElements"
        label="movimientos"
        singular="movimiento"
        @change="changeMovementPage"
      />
    </template>

    <!-- Alertas -->
    <template v-else>
      <p v-if="!alerts.length" class="empty-state">No hay alertas de stock mínimo.</p>
      <ul v-else class="alerts">
        <li v-for="a in alerts" :key="a.id" :class="{ resolved: a.resolved }">
          <div>
            <strong>{{ a.productName }}</strong>
            <span class="muted">Quedó en {{ a.stock }} con mínimo de {{ a.minimumStock }}, {{ formatDate(a.createdAt) }}.</span>
          </div>
          <span class="tag" :class="a.resolved ? 'tag-ok' : 'tag-danger'">{{ a.resolved ? 'Resuelta' : 'Abierta' }}</span>
        </li>
      </ul>
      <p class="muted small">Una alerta se resuelve al registrar una entrada que deje la existencia en el mínimo o más.</p>
    </template>

    <InventoryProductDialog
      :open="addOpen"
      :branch-id="branchId"
      :existing="items.map((i) => i.productId)"
      @close="addOpen = false"
      @saved="onAdded"
    />

    <StockMovementDialog
      :open="dialog.open"
      :mode="dialog.mode"
      :item="dialog.item"
      :branch-id="branchId"
      @close="dialog.open = false"
      @saved="onSaved"
    />
  </section>
</template>

<style scoped>
.head-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.head-actions .btn {
  height: 44px;
}

.branch {
  width: auto;
  min-width: 200px;
  height: 44px;
}

.tab-bar .tag {
  margin-left: 6px;
}

.check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
}

.check input {
  width: 18px;
  height: 18px;
  accent-color: var(--crimson);
}

.table td {
  white-space: nowrap;
}

.name {
  font-weight: 600;
}

.low .stock {
  color: var(--danger);
  font-weight: 800;
}

.in {
  color: var(--ok);
}

.out {
  color: var(--danger);
}

.actions {
  text-align: right;
}

.actions .text-btn + .text-btn {
  margin-left: 14px;
}

.alerts {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--surface);
}

.alerts li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
}

.alerts li:last-child {
  border-bottom: none;
}

.alerts li.resolved {
  opacity: 0.65;
}

.alerts .muted {
  display: block;
  font-size: 13px;
}

.small {
  margin: 0;
  font-size: 13px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
</style>
