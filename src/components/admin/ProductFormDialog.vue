<script setup>
import { computed, reactive, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import { createProduct, updateProduct } from '@/api/products'
import { errorCode } from '@/api/http'

const ERRORS = {
  product_name_taken: 'Ya existe un producto con ese nombre.',
  product_category_not_found: 'Esa categoría ya no existe.',
  invalid_request: 'Revisa el nombre, la categoría y el precio.',
  network_error: 'No hay conexión con el servidor.',
}

const props = defineProps({
  open: { type: Boolean, default: false },
  product: { type: Object, default: null }, // null = nuevo
  categories: { type: Array, required: true },
})

const emit = defineEmits(['close', 'saved'])

const form = reactive({ name: '', categoryId: null, price: '', requiresKitchen: false })
const error = ref('')
const saving = ref(false)
const isEdit = computed(() => Boolean(props.product))

watch(
  () => props.open,
  (open) => {
    if (!open) return
    form.name = props.product?.name ?? ''
    form.categoryId = props.product?.categoryId ?? props.categories[0]?.id ?? null
    form.price = props.product?.price ?? ''
    form.requiresKitchen = props.product?.requiresKitchen ?? false
    error.value = ''
  },
)

async function submit() {
  error.value = ''
  if (!form.name.trim() || form.name.trim().length > 80) {
    error.value = 'El nombre es obligatorio y tiene como máximo 80 caracteres.'
    return
  }
  if (!(Number(form.price) > 0)) {
    error.value = 'El precio debe ser mayor que cero.'
    return
  }
  saving.value = true
  const payload = {
    name: form.name.trim(),
    categoryId: form.categoryId,
    price: Number(form.price),
    requiresKitchen: form.requiresKitchen,
  }
  try {
    const saved = isEdit.value ? await updateProduct(props.product.id, payload) : await createProduct(payload)
    emit('saved', saved, isEdit.value)
  } catch (e) {
    const code = errorCode(e)
    error.value = ERRORS[code] ?? `No se pudo guardar el producto (${code}).`
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog :open="open" :title="isEdit ? `Editar ${product.name}` : 'Nuevo producto'" @close="emit('close')">
    <form class="product-form" novalidate @submit.prevent="submit">
      <div class="field">
        <label for="product-name">Nombre</label>
        <input id="product-name" v-model="form.name" class="input" maxlength="80" />
      </div>
      <div class="form-grid">
        <div class="field">
          <label for="product-category">Categoría</label>
          <select id="product-category" v-model="form.categoryId" class="input">
            <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </div>
        <div class="field">
          <label for="product-price">Precio (Q)</label>
          <input id="product-price" v-model="form.price" class="input" type="number" min="0.01" step="0.01" inputmode="decimal" />
        </div>
      </div>
      <label class="check">
        <input v-model="form.requiresKitchen" type="checkbox" />
        Lo prepara cocina
      </label>
      <p v-if="isEdit" class="muted small">El nuevo precio aplica a los pedidos que se carguen desde ahora.</p>
      <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" @click="emit('close')">Cancelar</button>
        <button type="submit" class="btn btn-primary" :disabled="saving">{{ saving ? 'Guardando…' : 'Guardar' }}</button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.product-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.product-form p {
  margin: 0;
}

.check {
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 600;
}

.check input {
  width: 18px;
  height: 18px;
  accent-color: var(--crimson);
}

.small {
  font-size: 13px;
}
</style>
