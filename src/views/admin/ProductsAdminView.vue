<script setup>
import { onMounted, ref, watch } from 'vue'
import AppPagination from '@/components/AppPagination.vue'
import ProductFormDialog from '@/components/admin/ProductFormDialog.vue'
import { PRODUCTS_CONNECTED, getAdminProducts, getProductCategories, setProductActive } from '@/api/products'
import { errorCode } from '@/api/http'
import { formatQ } from '@/utils/money'

const products = ref([])
const categories = ref([])
const pageInfo = ref({ page: 0, totalPages: 1, totalElements: 0 })
const page = ref(0)
const loading = ref(true)
const message = ref({ type: '', text: '' })

const search = ref('')
const query = ref('')
const categoryFilter = ref('')
const statusFilter = ref('')

const formOpen = ref(false)
const editing = ref(null)

async function load() {
  loading.value = true
  try {
    const result = await getAdminProducts({
      q: query.value,
      categoryId: categoryFilter.value,
      active: statusFilter.value === '' ? undefined : statusFilter.value === 'true',
      page: page.value,
      size: 20,
    })
    products.value = result.content
    pageInfo.value = result
  } catch (e) {
    message.value = { type: 'error', text: `No se pudo cargar el catálogo (${errorCode(e)}).` }
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  try {
    categories.value = await getProductCategories()
  } catch {
    // sin categorías el formulario no se puede usar, pero la lista sí
  }
  load()
})

watch([query, categoryFilter, statusFilter], () => {
  page.value = 0
  load()
})

let searchTimer = null
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => (query.value = value.trim()), 350)
})

function changePage(value) {
  page.value = value
  load()
}

function openForm(product = null) {
  editing.value = product
  formOpen.value = true
}

function onSaved(product, wasEdit) {
  formOpen.value = false
  message.value = { type: 'ok', text: wasEdit ? `Se actualizó ${product.name}.` : `Se agregó ${product.name} al catálogo.` }
  load()
}

async function toggle(product) {
  try {
    await setProductActive(product.id, !product.active)
    message.value = {
      type: 'ok',
      text: product.active ? `${product.name} ya no aparece en la carta.` : `${product.name} vuelve a la carta.`,
    }
    load()
  } catch (e) {
    message.value = { type: 'error', text: `No se pudo cambiar el estado (${errorCode(e)}).` }
  }
}
</script>

<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h1>Productos</h1>
        <p class="page-sub">Carta de consumos que se cargan a las estancias.</p>
      </div>
      <button type="button" class="btn btn-primary" :disabled="!categories.length" @click="openForm()">
        Nuevo producto
      </button>
    </header>

    <p v-if="!PRODUCTS_CONNECTED" class="notice notice-warn">
      Vista previa con datos de ejemplo: el backend todavía no publica el catálogo de productos.
    </p>

    <div class="toolbar">
      <input v-model="search" class="input" type="search" placeholder="Buscar producto" aria-label="Buscar producto" />
      <select v-model="categoryFilter" class="input" aria-label="Filtrar por categoría">
        <option value="">Todas las categorías</option>
        <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>
      <select v-model="statusFilter" class="input" aria-label="Filtrar por estado">
        <option value="">Activos e inactivos</option>
        <option value="true">Solo activos</option>
        <option value="false">Solo inactivos</option>
      </select>
    </div>

    <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
      {{ message.text }}
    </p>

    <p v-if="loading" class="empty-state">Cargando catálogo…</p>
    <p v-else-if="!products.length" class="empty-state">No hay productos con estos filtros.</p>

    <div v-else class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Producto</th>
            <th>Categoría</th>
            <th class="num">Precio</th>
            <th>Preparación</th>
            <th>Estado</th>
            <th><span class="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in products" :key="p.id" :class="{ inactive: !p.active }">
            <td class="name">{{ p.name }}</td>
            <td>{{ p.categoryName }}</td>
            <td class="num">{{ formatQ(p.price) }}</td>
            <td>{{ p.requiresKitchen ? 'Cocina' : 'Directo del almacén' }}</td>
            <td>
              <span class="tag" :class="p.active ? 'tag-ok' : ''">{{ p.active ? 'Activo' : 'Inactivo' }}</span>
            </td>
            <td class="actions">
              <button type="button" class="text-btn" @click="openForm(p)">Editar</button>
              <button type="button" class="text-btn" :class="{ danger: p.active }" @click="toggle(p)">
                {{ p.active ? 'Desactivar' : 'Activar' }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppPagination
      :page="pageInfo.page"
      :total-pages="pageInfo.totalPages"
      :total-elements="pageInfo.totalElements"
      label="productos"
      singular="producto"
      @change="changePage"
    />

    <ProductFormDialog
      :open="formOpen"
      :product="editing"
      :categories="categories"
      @close="formOpen = false"
      @saved="onSaved"
    />
  </section>
</template>

<style scoped>
.table td {
  white-space: nowrap;
}

.name {
  font-weight: 600;
}

.inactive td {
  color: var(--ink-2);
}

.actions {
  text-align: right;
}

.actions .text-btn + .text-btn {
  margin-left: 14px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
</style>
