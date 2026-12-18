<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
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

const stays = ref([])
const menu = ref([])
const loading = ref(true)
const loadError = ref('')

const stayId = ref(null)
const origin = ref('ROOM')
const cart = reactive({}) // productId → cantidad
const saving = ref(false)
const error = ref('')

const categories = computed(() => {
  const groups = new Map()
  for (const product of menu.value) {
    if (!groups.has(product.categoryName)) groups.set(product.categoryName, [])
    groups.get(product.categoryName).push(product)
  }
  return [...groups.entries()]
})

const lines = computed(() =>
  menu.value.filter((p) => cart[p.id] > 0).map((p) => ({ ...p, quantity: cart[p.id], subtotal: p.price * cart[p.id] })),
)
// Subtotal del pedido como referencia; lo que se cobra lo calcula el servidor al salir
const subtotal = computed(() => lines.value.reduce((sum, line) => sum + line.subtotal, 0))

async function load() {
  loading.value = true
  try {
    // con el backend real las estancias salen del tablero; en datos de ejemplo, de la simulación
    const [stayList, products] = await Promise.all([useMocks ? getActiveStays() : getActiveStaysFromBoard(), getMenu()])
    stays.value = stayList
    menu.value = products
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

async function submit() {
  error.value = ''
  saving.value = true
  try {
    const order = await createOrder({
      roomNumber: stays.value.find((s) => s.id === stayId.value)?.roomNumber,
      stayId: stayId.value,
      origin: origin.value,
      items: lines.value.map((line) => ({ productId: line.id, quantity: line.quantity })),
    })
    Object.keys(cart).forEach((key) => delete cart[key])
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
  <section class="panel new-order">
    <h2>Nuevo pedido</h2>

    <p v-if="loading" class="muted">Cargando…</p>
    <p v-else-if="loadError" class="notice notice-error">{{ loadError }}</p>
    <p v-else-if="!stays.length" class="muted">No hay estancias activas a las que cargar un pedido.</p>

    <template v-else>
      <div class="form-grid">
        <div class="field">
          <label for="order-stay">Habitación</label>
          <select id="order-stay" v-model="stayId" class="input">
            <option v-for="stay in stays" :key="stay.id" :value="stay.id">
              {{ stay.roomNumber }}, {{ stay.plate ?? stay.anonymousCode }}
            </option>
          </select>
        </div>
        <div class="field">
          <label for="order-origin">Pedido desde</label>
          <select id="order-origin" v-model="origin" class="input">
            <option value="ROOM">La habitación</option>
            <option value="RECEPTION">Recepción</option>
          </select>
        </div>
      </div>

      <div v-for="[category, products] in categories" :key="category" class="category">
        <h3>{{ category }}</h3>
        <ul class="products">
          <li v-for="product in products" :key="product.id" :class="{ picked: cart[product.id] }">
            <span class="name">
              {{ product.name }}
              <small>
                {{ formatQ(product.price) }}<template v-if="product.requiresKitchen">, cocina</template>
                <template v-if="product.stock !== null && product.stock <= 5">, quedan {{ product.stock }}</template>
              </small>
            </span>
            <span class="qty">
              <button type="button" :aria-label="`Quitar ${product.name}`" :disabled="!cart[product.id]" @click="add(product, -1)">−</button>
              <output>{{ cart[product.id] ?? 0 }}</output>
              <button
                type="button"
                :aria-label="`Agregar ${product.name}`"
                :disabled="(cart[product.id] ?? 0) >= limit(product)"
                @click="add(product, 1)"
              >
                +
              </button>
            </span>
          </li>
        </ul>
      </div>

      <footer class="cart">
        <p>
          <span>{{ lines.length ? `${lines.reduce((n, l) => n + l.quantity, 0)} producto(s)` : 'Sin productos' }}</span>
          <strong>{{ formatQ(subtotal) }}</strong>
        </p>
        <p class="muted small">Se carga a la estancia y se cobra en la salida.</p>
        <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>
        <button type="button" class="btn btn-primary btn-block" :disabled="saving || !lines.length" @click="submit">
          {{ saving ? 'Cargando…' : 'Cargar a la estancia' }}
        </button>
      </footer>
    </template>
  </section>
</template>

<style scoped>
.new-order {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.new-order h2 {
  font-size: 20px;
}

.category h3 {
  margin-bottom: 8px;
  color: var(--ink-2);
  font-size: 14px;
}

.products {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid var(--line);
  border-radius: 14px;
}

.products li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--line);
}

.products li:last-child {
  border-bottom: none;
}

.products li.picked {
  background: var(--crimson-soft);
}

.name {
  display: flex;
  flex-direction: column;
  font-weight: 600;
}

.name small {
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 500;
}

.qty {
  display: flex;
  align-items: center;
  gap: 6px;
}

.qty button {
  width: 38px;
  height: 38px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface-2);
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
  min-width: 24px;
  font-weight: 700;
  text-align: center;
}

.cart {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}

.cart p {
  display: flex;
  justify-content: space-between;
  margin: 0;
}

.cart strong {
  font-size: 22px;
}

.small {
  font-size: 13px;
}
</style>
