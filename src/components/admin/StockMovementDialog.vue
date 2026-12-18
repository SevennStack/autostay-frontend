<script setup>
import { reactive, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import { registerMovement, updateMinimumStock } from '@/api/inventory'
import { errorCode } from '@/api/http'

const ERRORS = {
  negative_stock: 'El ajuste dejaría la existencia bajo cero.',
  invalid_request: 'Revisa la cantidad: debe ser un número entero distinto de cero.',
  network_error: 'No hay conexión con el servidor.',
}

// mode: 'ENTRY' (entrada de mercadería), 'ADJUSTMENT' (conteo físico) o 'MINIMUM' (cambiar el mínimo)
const props = defineProps({
  open: { type: Boolean, default: false },
  mode: { type: String, default: 'ENTRY' },
  item: { type: Object, default: null },
  branchId: { type: Number, default: null },
})

const emit = defineEmits(['close', 'saved'])

const TITLES = { ENTRY: 'Registrar entrada', ADJUSTMENT: 'Ajustar existencia', MINIMUM: 'Cambiar mínimo' }

const form = reactive({ quantity: '', note: '' })
const error = ref('')
const saving = ref(false)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    form.quantity = props.mode === 'MINIMUM' ? props.item?.minimumStock ?? 0 : ''
    form.note = ''
    error.value = ''
  },
)

async function submit() {
  error.value = ''
  const quantity = Number(form.quantity)
  if (!Number.isInteger(quantity) || (props.mode === 'ENTRY' && quantity <= 0) || (props.mode === 'MINIMUM' && quantity < 0)) {
    error.value = props.mode === 'MINIMUM' ? 'El mínimo debe ser un entero de 0 en adelante.' : ERRORS.invalid_request
    return
  }
  if (props.mode === 'ADJUSTMENT' && (quantity === 0 || !form.note.trim())) {
    error.value = 'Indica cuánto cambia la existencia y el motivo del ajuste.'
    return
  }
  saving.value = true
  try {
    const result =
      props.mode === 'MINIMUM'
        ? await updateMinimumStock(props.branchId, props.item.productId, quantity)
        : await registerMovement({
            branchId: props.branchId,
            productId: props.item.productId,
            type: props.mode,
            quantity,
            note: form.note.trim() || null,
          })
    emit('saved', result, props.mode)
  } catch (e) {
    const code = errorCode(e)
    error.value = ERRORS[code] ?? `No se pudo guardar (${code}).`
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog :open="open" :title="item ? `${TITLES[mode]}: ${item.productName}` : ''" @close="emit('close')">
    <form v-if="item" class="movement" novalidate @submit.prevent="submit">
      <p class="muted">Existencia actual {{ item.stock }}, mínimo {{ item.minimumStock }}.</p>

      <div class="field">
        <label for="movement-qty">
          {{ mode === 'ENTRY' ? 'Unidades que entran' : mode === 'ADJUSTMENT' ? 'Diferencia del conteo' : 'Existencia mínima' }}
        </label>
        <input id="movement-qty" v-model="form.quantity" class="input" type="number" step="1" inputmode="numeric" />
        <span v-if="mode === 'ADJUSTMENT'" class="hint">Negativo si faltan unidades, positivo si sobran.</span>
      </div>

      <div v-if="mode !== 'MINIMUM'" class="field">
        <label for="movement-note">{{ mode === 'ADJUSTMENT' ? 'Motivo' : 'Nota (opcional)' }}</label>
        <input
          id="movement-note"
          v-model="form.note"
          class="input"
          maxlength="200"
          :placeholder="mode === 'ENTRY' ? 'Ej.: compra al proveedor' : 'Ej.: producto dañado'"
        />
      </div>

      <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>

      <div class="form-actions">
        <button type="button" class="btn btn-secondary" @click="emit('close')">Cancelar</button>
        <button type="submit" class="btn btn-primary" :disabled="saving">{{ saving ? 'Guardando…' : 'Guardar' }}</button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.movement {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.movement p {
  margin: 0;
}

.hint {
  color: var(--ink-2);
  font-size: 13px;
}
</style>
