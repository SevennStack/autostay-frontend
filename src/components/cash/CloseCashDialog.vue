<script setup>
import { computed, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import { closeCashShift } from '@/api/cash'
import { errorCode } from '@/api/http'
import { formatQ } from '@/utils/money'

const ERRORS = {
  closing_comment_required_for_difference: 'Hay diferencia entre lo esperado y lo contado: explica qué pasó en el comentario.',
  closing_comment_required: 'Hay diferencia entre lo esperado y lo contado: explica qué pasó en el comentario.',
  closing_comment_too_long: 'El comentario admite como máximo 500 caracteres.',
  cash_register_not_open: 'Esa caja ya no está abierta. La lista se actualizó.',
  forbidden: 'No tienes permiso para cerrar esta caja.',
  network_error: 'No hay conexión con el servidor.',
}

// summary: resumen de la caja con expectedCash calculado por el servidor
const props = defineProps({
  open: { type: Boolean, default: false },
  summary: { type: Object, default: null },
})

const emit = defineEmits(['close', 'closed'])

const declared = ref('')
const comment = ref('')
const error = ref('')
const saving = ref(false)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    declared.value = ''
    comment.value = ''
    error.value = ''
  },
)

// Vista previa para la recepcionista cuando el servidor ya dio el esperado;
// la diferencia oficial siempre la devuelve el cierre
const hasExpected = computed(() => props.summary?.expectedCash !== null && props.summary?.expectedCash !== undefined)
const difference = computed(() =>
  declared.value === '' || !hasExpected.value
    ? null
    : Math.round((Number(declared.value) - Number(props.summary.expectedCash)) * 100) / 100,
)

async function submit() {
  error.value = ''
  if (declared.value === '' || Number(declared.value) < 0) {
    error.value = 'Ingresa el efectivo que contaste.'
    return
  }
  saving.value = true
  try {
    const result = await closeCashShift(props.summary.id, {
      declaredCash: Number(declared.value),
      comment: comment.value.trim() || null,
    })
    emit('closed', result)
  } catch (e) {
    const code = errorCode(e)
    error.value = ERRORS[code] ?? `No se pudo cerrar la caja (${code}).`
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog :open="open" title="Cerrar caja" @close="emit('close')">
    <form v-if="summary" class="close-form" novalidate @submit.prevent="submit">
      <template v-if="hasExpected">
        <p class="expected">
          <span>Efectivo esperado</span>
          <strong>{{ formatQ(summary.expectedCash) }}</strong>
        </p>
        <p class="muted small">Fondo inicial más los cobros en efectivo del turno.</p>
      </template>
      <p v-else class="muted small">
        Cuenta el efectivo de la caja. Al cerrar, el servidor calcula el esperado (fondo inicial más cobros en efectivo)
        y la diferencia; si no cuadra, te pedirá el comentario.
      </p>

      <div class="field">
        <label for="cash-declared">Efectivo contado</label>
        <input
          id="cash-declared"
          v-model="declared"
          class="input"
          type="number"
          min="0"
          step="0.01"
          inputmode="decimal"
          autofocus
        />
      </div>

      <p v-if="difference !== null" class="difference" :class="{ short: difference < 0, over: difference > 0 }">
        <template v-if="difference === 0">Cuadra exacto.</template>
        <template v-else-if="difference < 0">Faltante de {{ formatQ(-difference) }}</template>
        <template v-else>Sobrante de {{ formatQ(difference) }}</template>
      </p>

      <div class="field">
        <label for="cash-comment">
          Comentario <span v-if="difference || !hasExpected" class="required">obligatorio si hay diferencia</span>
        </label>
        <textarea id="cash-comment" v-model="comment" class="input textarea" maxlength="500" rows="3"></textarea>
      </div>

      <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>

      <div class="form-actions">
        <button type="button" class="btn btn-secondary" @click="emit('close')">Cancelar</button>
        <button type="submit" class="btn btn-primary" :disabled="saving">
          {{ saving ? 'Cerrando…' : 'Cerrar caja' }}
        </button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.close-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.close-form p {
  margin: 0;
}

.expected {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

.expected strong {
  font-size: 24px;
  font-variant-numeric: tabular-nums;
}

.small {
  font-size: 13px;
}

.difference {
  font-weight: 700;
  color: var(--ok);
}

.difference.short {
  color: var(--danger);
}

.difference.over {
  color: var(--alert);
}

.required {
  color: var(--alert);
  font-weight: 500;
}

.textarea {
  height: auto;
  padding: 10px 14px;
  resize: vertical;
}
</style>
