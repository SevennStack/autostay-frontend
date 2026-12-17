<script setup>
import { computed, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import { getAdminProducts } from '@/api/products'
import { initializeProduct } from '@/api/inventory'
import { errorCode } from '@/api/http'

const ERRORS = {
  inventory_already_exists: 'Ese producto ya está en el inventario de la sucursal.',
  active_product_not_found: 'El producto no existe o está inactivo en el catálogo.',
  invalid_request: 'El mínimo debe ser un número entero de 0 en adelante.',
  network_error: 'No hay conexión con el servidor.',
}

// Agrega al inventario de la sucursal un producto del catálogo, con existencia cero
const props = defineProps({
  open: { type: Boolean, default: false },
  branchId: { type: Number, default: null },
  existing: { type: Array, default: () => [] }, // productId que ya están en el inventario
})

const emit = defineEmits(['close', 'saved'])

const products = ref([])
const productId = ref(null)
const minimum = ref(0)
const error = ref('')
const saving = ref(false)

const available = computed(() => products.value.filter((p) => !props.existing.includes(p.id)))

watch(
  () => props.open,
  async (open) => {
    if (!open) return
    error.value = ''
    minimum.value = 0
    try {
      products.value = (await getAdminProducts({ active: true, size: 100 })).content
      productId.value = available.value[0]?.id ?? null
    } catch (e) {
      error.value = `No se pudo cargar el catálogo (${errorCode(e)}).`
    }
  },
)

async function submit() {
  error.value = ''
  if (!Number.isInteger(Number(minimum.value)) || Number(minimum.value) < 0) {
    error.value = ERRORS.invalid_request
    return
  }
  saving.value = true
  try {
    const item = await initializeProduct(props.branchId, productId.value, Number(minimum.value))
    emit('saved', item)
  } catch (e) {
    const code = errorCode(e)
    error.value = ERRORS[code] ?? `No se pudo agregar (${code}).`
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog :open="open" title="Agregar producto al inventario" @close="emit('close')">
    <form class="init" novalidate @submit.prevent="submit">
      <p v-if="!available.length && !error" class="muted">
        Todos los productos activos del catálogo ya están en esta sucursal. Crea productos nuevos en Productos.
      </p>
      <template v-else>
        <div class="field">
          <label for="init-product">Producto</label>
          <select id="init-product" v-model="productId" class="input">
            <option v-for="p in available" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </div>
        <div class="field">
          <label for="init-minimum">Existencia mínima</label>
          <input id="init-minimum" v-model="minimum" class="input" type="number" min="0" step="1" inputmode="numeric" />
        </div>
        <p class="muted small">Empieza con existencia 0. Las unidades se suman después con "Entrada".</p>
      </template>
      <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" @click="emit('close')">Cancelar</button>
        <button type="submit" class="btn btn-primary" :disabled="saving || !productId">
          {{ saving ? 'Agregando…' : 'Agregar' }}
        </button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.init {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.init p {
  margin: 0;
}

.small {
  font-size: 13px;
}
</style>
