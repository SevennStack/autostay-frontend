<script setup>
import { computed, reactive, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import { createSetting, updateSetting } from '@/api/settings'
import { errorCode } from '@/api/http'

const ERRORS = {
  setting_already_exists: 'Ya existe una regla con esa clave (puede estar desactivada).',
  setting_protected: 'Esta regla la usa el sistema: solo puedes cambiar su nombre y su descripción.',
  setting_not_found: 'Esa regla ya no existe.',
  invalid_setting_range: 'Revisa el mínimo y el máximo: deben ser enteros de 0 a 1 000 000, con el mínimo menor o igual al máximo.',
  invalid_setting_value: 'El valor debe estar dentro del rango.',
  invalid_request: 'Revisa los campos: la clave, el nombre, el grupo y la unidad son obligatorios.',
  network_error: 'No hay conexión con el servidor.',
}

const MAX_BOUND = 1_000_000

const props = defineProps({
  open: { type: Boolean, default: false },
  rule: { type: Object, default: null }, // null = regla nueva
  groups: { type: Array, default: () => [] }, // nombres de grupo que ya existen, para sugerirlos
})

const emit = defineEmits(['close', 'saved'])

const form = reactive({ key: '', name: '', description: '', group: '', unit: '', min: 0, max: 100, value: '' })
const error = ref('')
const saving = ref(false)
const isEdit = computed(() => Boolean(props.rule))
const isSystem = computed(() => Boolean(props.rule?.system))

watch(
  () => props.open,
  (open) => {
    if (!open) return
    form.key = props.rule?.key ?? ''
    form.name = props.rule?.name ?? ''
    form.description = props.rule?.description ?? ''
    form.group = props.rule?.group ?? props.groups[0] ?? ''
    form.unit = props.rule?.unit ?? ''
    form.min = props.rule?.min ?? 0
    form.max = props.rule?.max ?? 100
    form.value = ''
    error.value = ''
  },
)

const isBound = (n) => n !== '' && n !== null && Number.isInteger(Number(n)) && Number(n) >= 0 && Number(n) <= MAX_BOUND

function validate() {
  if (!isEdit.value && !/^[a-z][a-z0-9_]{2,99}$/.test(form.key)) {
    return 'La clave usa solo minúsculas, números y guion bajo, empieza con letra y tiene de 3 a 100 caracteres.'
  }
  if (!form.name.trim() || form.name.trim().length > 100) return 'El nombre es obligatorio y tiene como máximo 100 caracteres.'
  if (!form.group.trim() || form.group.trim().length > 60) return 'El grupo es obligatorio y tiene como máximo 60 caracteres.'
  if (!form.unit.trim() || form.unit.trim().length > 20) return 'La unidad es obligatoria y tiene como máximo 20 caracteres.'
  if (form.description.trim().length > 255) return 'La descripción tiene como máximo 255 caracteres.'
  if (!isBound(form.min) || !isBound(form.max) || Number(form.min) > Number(form.max)) {
    return 'El mínimo y el máximo deben ser enteros de 0 a 1 000 000, con el mínimo menor o igual al máximo.'
  }
  if (isEdit.value) {
    if (Number(props.rule.value) < Number(form.min) || Number(props.rule.value) > Number(form.max)) {
      return `El valor actual (${props.rule.value}) debe quedar dentro del nuevo rango.`
    }
  } else if (form.value === '' || !Number.isInteger(Number(form.value)) || Number(form.value) < Number(form.min) || Number(form.value) > Number(form.max)) {
    return 'El valor inicial debe ser un entero dentro del rango.'
  }
  return ''
}

async function submit() {
  error.value = validate()
  if (error.value) return
  saving.value = true
  const details = {
    name: form.name.trim(),
    description: form.description.trim() || null,
    group: form.group.trim(),
    unit: form.unit.trim(),
    min: Number(form.min),
    max: Number(form.max),
  }
  try {
    const saved = isEdit.value
      ? await updateSetting(props.rule.key, details)
      : await createSetting({ key: form.key, ...details, value: Number(form.value) })
    emit('saved', saved, isEdit.value)
  } catch (e) {
    const code = errorCode(e)
    error.value = ERRORS[code] ?? `No se pudo guardar la regla (${code}).`
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog :open="open" :title="isEdit ? `Editar ${rule.name}` : 'Nueva regla'" wide @close="emit('close')">
    <form class="rule-form" novalidate @submit.prevent="submit">
      <p v-if="isSystem" class="notice notice-warn">
        Esta regla la usa el sistema: solo puedes cambiar su nombre y su descripción.
      </p>
      <p v-else-if="!isEdit" class="notice notice-warn">
        Las reglas nuevas se guardan y se pueden consultar, pero no cambian los cálculos del sistema hasta que se
        programe su uso.
      </p>

      <div class="form-grid">
        <div class="field">
          <label for="rule-key">Clave</label>
          <input
            id="rule-key"
            v-model="form.key"
            class="input"
            maxlength="100"
            autocomplete="off"
            placeholder="salida_tardia_minutos"
            :disabled="isEdit"
          />
        </div>
        <div class="field">
          <label for="rule-name">Nombre</label>
          <input id="rule-name" v-model="form.name" class="input" maxlength="100" />
        </div>
      </div>

      <div class="form-grid">
        <div class="field">
          <label for="rule-group">Grupo</label>
          <input id="rule-group" v-model="form.group" class="input" maxlength="60" list="rule-groups" :disabled="isSystem" />
          <datalist id="rule-groups">
            <option v-for="g in groups" :key="g" :value="g" />
          </datalist>
        </div>
        <div class="field">
          <label for="rule-unit">Unidad</label>
          <input id="rule-unit" v-model="form.unit" class="input" maxlength="20" placeholder="min, %, visita…" :disabled="isSystem" />
        </div>
      </div>

      <div class="form-grid" :class="{ three: !isEdit }">
        <div class="field">
          <label for="rule-min">Mínimo</label>
          <input id="rule-min" v-model="form.min" class="input" type="number" min="0" step="1" inputmode="numeric" :disabled="isSystem" />
        </div>
        <div class="field">
          <label for="rule-max">Máximo</label>
          <input id="rule-max" v-model="form.max" class="input" type="number" min="0" step="1" inputmode="numeric" :disabled="isSystem" />
        </div>
        <div v-if="!isEdit" class="field">
          <label for="rule-value">Valor inicial</label>
          <input id="rule-value" v-model="form.value" class="input" type="number" step="1" inputmode="numeric" />
        </div>
      </div>

      <div class="field">
        <label for="rule-description">Descripción</label>
        <textarea id="rule-description" v-model="form.description" class="input textarea" maxlength="255" rows="3"></textarea>
      </div>

      <p v-if="isEdit && !isSystem" class="muted small">
        El valor se cambia desde la lista. Si cambias el rango, el valor actual debe seguir dentro de él.
      </p>
      <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" @click="emit('close')">Cancelar</button>
        <button type="submit" class="btn btn-primary" :disabled="saving">{{ saving ? 'Guardando…' : 'Guardar' }}</button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.rule-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.rule-form p {
  margin: 0;
}

.form-grid.three {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.textarea {
  height: auto;
  padding: 10px 14px;
  resize: vertical;
}

.small {
  font-size: 13px;
}

@media (max-width: 720px) {
  .form-grid.three {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
