<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { getActiveStays } from '@/api/checkout'
import { getActiveStaysFromBoard } from '@/api/rooms'
import { getMenu } from '@/api/products'
import { createOrder } from '@/api/orders'
import { errorCode } from '@/api/http'
import { formatQ } from '@/utils/money'

const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'
const MAX_PER_PRODUCT = 20

const ERRORS = {
  stay_not_active: 'Esa estancia ya se cerró: los pedidos solo se cargan a estancias activas.',
  insufficient_stock: 'No hay existencias suficientes de algún producto. Ajusta las cantidades.',
  inventory_not_found: 'Algún producto no está en el inventario de esta sucursal. Avisa al administrador.',
  product_inactive: 'Algún producto ya no está en la carta. La lista se actualizó.',
  product_not_found: 'Algún producto ya no existe. La lista se actualizó.',
  network_error: 'No hay conexión con el servidor.',
}

const emit = defineEmits(['created'])
const route = useRoute()

const stays = ref([])
const menu = ref([])
const loading = ref(true)
const loadError = ref('')

const stayId = ref(null)
const origin = ref('ROOM')
const cart = reactive({}) // productId → cantidad
const saving = ref(false)
const error = ref('')
const category = ref('')
const search = ref('')

const categoryNames = computed(() => [...new Set(menu.value.map((p) => p.categoryName))])

const visibleProducts = computed(() => {
  const text = search.value.trim().toLowerCase()
  return menu.value.filter(
    (p) => (text ? p.name.toLowerCase().includes(text) : !category.value || p.categoryName === category.value),
  )
})

const selectedStay = computed(() => stays.value.find((s) => s.id === stayId.value))

const lines = computed(() =>
  menu.value.filter((p) => cart[p.id] > 0).map((p) => ({ ...p, quantity: cart[p.id], subtotal: p.price * cart[p.id] })),
)
const units = computed(() => lines.value.reduce((n, line) => n + line.quantity, 0))
// Subtotal del pedido como referencia; lo que se cobra lo calcula el servidor al salir
const subtotal = computed(() => lines.value.reduce((sum, line) => sum + line.subtotal, 0))

async function load() {
  loading.value = true
  try {
    // con el backend real las estancias salen del tablero; en datos de ejemplo, de la simulación
    const [stayList, products] = await Promise.all([useMocks ? getActiveStays() : getActiveStaysFromBoard(), getMenu()])
    stays.value = stayList.sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }))
    menu.value = products
    // si viene de registrar una entrada, la estancia ya llega elegida
    const fromEntry = Number(route.query.estancia)
    if (stays.value.some((s) => s.id === fromEntry) && stayId.value === null) stayId.value = fromEntry
    if (!stays.value.some((s) => s.id === stayId.value)) stayId.value = stays.value[0]?.id ?? null
  } catch (e) {
    loadError.value = `No se pudo preparar el pedido (${errorCode(e)}).`
  } finally {
    loading.value = false
  }
}

onMounted(load)

function add(product, delta) {
  const next = (cart[product.id] ?? 0) + delta
  cart[product.id] = Math.max(0, Math.min(next, limit(product)))
}

// la carta real no trae existencias: el servidor rechaza con insufficient_stock si no alcanza
function limit(product) {
  return product.stock ?? MAX_PER_PRODUCT
}

function clearCart() {
  Object.keys(cart).forEach((key) => delete cart[key])
}

async function submit() {
  error.value = ''
  saving.value = true
  try {
    const order = await createOrder({
      roomNumber: selectedStay.value?.roomNumber,
      stayId: stayId.value,
      origin: origin.value,
      items: lines.value.map((line) => ({ productId: line.id, quantity: line.quantity })),
    })
    clearCart()
    emit('created', order)
    load()
  } catch (e) {
    const code = errorCode(e)
    error.value = ERRORS[code] ?? `No se pudo cargar el pedido (${code}).`
    if (code === 'stay_not_active') load()
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <p v-if="loading" class="empty-state">Cargando la carta…</p>
  <p v-else-if="loadError" class="notice notice-error">{{ loadError }}</p>
  <p v-else-if="!stays.length" class="empty-state">No hay estancias activas a las que cargar un pedido.</p>

  <div v-else class="order-builder">
    <!-- Habitación -->
    <section class="rooms" aria-label="Habitación del pedido">
      <h2>¿Para qué habitación?</h2>
      <div class="room-list">
        <button
          v-for="stay in stays"
          :key="stay.id"
          type="button"
          class="room"
          :class="{ active: stay.id === stayId }"
          :aria-pressed="stay.id === stayId"
          @click="stayId = stay.id"
        >
          <strong>{{ stay.roomNumber }}</strong>
          <small>{{ stay.roomType }}</small>
        </button>
      </div>
    </section>

    <div class="layout">
      <!-- Carta -->
      <section class="menu" aria-label="Carta">
        <div class="menu-tools">
          <nav class="tab-bar" aria-label="Categorías">
            <button type="button" :class="{ active: !category && !search }" @click=";(category = ''), (search = '')">
              Todo
            </button>
            <button
              v-for="name in categoryNames"
              :key="name"
              type="button"
              :class="{ active: category === name && !search }"
              @click=";(category = name), (search = '')"
            >
              {{ name }}
            </button>
          </nav>
          <input v-model="search" class="input search" type="search" placeholder="Buscar producto" aria-label="Buscar producto" />
        </div>

        <p v-if="!visibleProducts.length" class="empty-state">Ningún producto coincide con la búsqueda.</p>
        <div v-else class="products">
          <div v-for="product in visibleProducts" :key="product.id" class="product" :class="{ picked: cart[product.id] }">
            <button
              type="button"
              class="product-main"
              :disabled="(cart[product.id] ?? 0) >= limit(product)"
              :aria-label="`Agregar ${product.name}`"
              @click="add(product, 1)"
            >
              <span class="name">{{ product.name }}</span>
              <span class="meta">
                <strong>{{ formatQ(product.price) }}</strong>
                <small v-if="product.requiresKitchen">Cocina</small>
              </span>
            </button>
            <span v-if="cart[product.id]" class="qty">
              <button type="button" :aria-label="`Quitar ${product.name}`" @click="add(product, -1)">−</button>
              <output>{{ cart[product.id] }}</output>
              <button
                type="button"
                :aria-label="`Agregar ${product.name}`"
                :disabled="cart[product.id] >= limit(product)"
                @click="add(product, 1)"
              >
                +
              </button>
            </span>
          </div>
        </div>
      </section>

      <!-- Pedido -->
      <aside class="panel cart">
        <header>
          <h2>Pedido para la {{ selectedStay?.roomNumber }}</h2>
          <button v-if="lines.length" type="button" class="text-btn" @click="clearCart">Vaciar</button>
        </header>

        <div class="choices origin">
          <label :class="{ active: origin === 'ROOM' }">
            <input v-model="origin" type="radio" value="ROOM" />
            Pidió la habitación
          </label>
          <label :class="{ active: origin === 'RECEPTION' }">
            <input v-model="origin" type="radio" value="RECEPTION" />
            Desde recepción
          </label>
        </div>

        <p v-if="!lines.length" class="hint">Toca un producto de la carta para agregarlo.</p>
        <ul v-else class="lines">
          <li v-for="line in lines" :key="line.id">
            <span><b>{{ line.quantity }}</b> {{ line.name }}</span>
            <span class="num">{{ formatQ(line.subtotal) }}</span>
          </li>
        </ul>

        <p class="total">
          <span>{{ units ? `${units} producto(s)` : 'Total' }}</span>
          <strong>{{ formatQ(subtotal) }}</strong>
        </p>
        <p class="muted small">Se carga a la estancia y se cobra en la salida.</p>
        <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>
        <button type="button" class="btn btn-primary btn-block" :disabled="saving || !lines.length" @click="submit">
          {{ saving ? 'Cargando…' : 'Cargar a la estancia' }}
        </button>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.order-builder {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

h2 {
  font-size: 18px;
}

.rooms h2 {
  margin-bottom: 10px;
}

.room-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.room {
  display: flex;
  flex-direction: column;
  min-width: 86px;
  padding: 10px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.room strong {
  font-size: 20px;
}

.room small {
  color: var(--ink-2);
  font-size: 12px;
}

.room.active {
  border-color: var(--crimson);
  background: var(--crimson-soft);
}

.room:focus-visible,
.product-main:focus-visible {
  outline: none;
  box-shadow: 0 0 0 4px var(--crimson-ring);
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 20px;
  align-items: start;
}

.menu {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.menu-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.menu-tools .tab-bar {
  flex: 1;
}

.search {
  width: 220px;
  height: 42px;
}

.products {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 10px;
}

.product {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
  overflow: hidden;
}

.product.picked {
  border-color: var(--crimson);
}

.product-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  min-height: 92px;
  padding: 14px;
  border: none;
  background: none;
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.product-main:hover:not(:disabled) {
  background: var(--surface-2);
}

.product-main:disabled {
  cursor: default;
}

.name {
  font-weight: 700;
  line-height: 1.3;
}

.meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.meta small {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--alert-soft);
  color: var(--alert);
  font-size: 11px;
  font-weight: 700;
}

.qty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px;
  background: var(--crimson-soft);
}

.qty button {
  width: 36px;
  height: 34px;
  border: none;
  border-radius: 8px;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 18px;
  font-weight: 700;
  cursor: pointer;
}

.qty button:disabled {
  opacity: 0.4;
  cursor: default;
}

.qty output {
  font-weight: 800;
}

.cart {
  position: sticky;
  top: 90px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 20px;
}

.cart header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.cart p {
  margin: 0;
}

.origin label {
  min-height: 40px;
  padding: 0 12px;
  font-size: 14px;
}

.hint {
  padding: 18px;
  border: 1px dashed var(--line);
  border-radius: 12px;
  color: var(--ink-2);
  font-size: 14px;
  text-align: center;
}

.lines {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.lines li {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}

.lines b {
  color: var(--coral);
}

.num {
  font-variant-numeric: tabular-nums;
}

.total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}

.total strong {
  font-size: 24px;
}

.small {
  font-size: 13px;
}

@media (max-width: 960px) {
  .layout {
    grid-template-columns: 1fr;
  }

  .cart {
    position: static;
  }

  .search {
    width: 100%;
  }
}
</style>
