<script setup>
import { computed, reactive, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import { createBranch, updateBranch } from '@/api/branches'
import { errorCode } from '@/api/http'

const props = defineProps({
  open: { type: Boolean, default: false },
  branch: { type: Object, default: null }, // null = crear
})

const emit = defineEmits(['close', 'saved', 'toggle'])

const PHONE_PATTERN = /^[0-9+\- ]{8,20}$/
const ERRORS = {
  branch_name_taken: 'Ya existe una sucursal con ese nombre.',
  branch_not_found: 'La sucursal ya no existe.',
  invalid_request: 'Revisa los datos del formulario.',
  network_error: 'No hay conexión con el servidor.',
}

const form = reactive({ name: '', address: '', phone: '' })
const fieldErrors = reactive({ name: '', address: '', phone: '' })
const errorMessage = ref('')
const saving = ref(false)

const isEdit = computed(() => Boolean(props.branch))
const title = computed(() => (isEdit.value ? `Editar ${props.branch.name}` : 'Nueva sucursal'))

watch(
  () => props.open,
  (open) => {
    if (!open) return
    form.name = props.branch?.name ?? ''
    form.address = props.branch?.address ?? ''
    form.phone = props.branch?.phone ?? ''
    Object.assign(fieldErrors, { name: '', address: '', phone: '' })
    errorMessage.value = ''
  },
)

function validate() {
  fieldErrors.name = form.name.trim() ? '' : 'Escribe el nombre de la sucursal.'
  fieldErrors.address = form.address.trim() ? '' : 'Escribe la dirección.'
  fieldErrors.phone = PHONE_PATTERN.test(form.phone.trim()) ? '' : 'Usa de 8 a 20 dígitos (puede llevar +, - o espacios).'
  return !Object.values(fieldErrors).some(Boolean)
}

async function submit() {
  errorMessage.value = ''
  if (!validate()) return
  saving.value = true
  const payload = { name: form.name.trim(), address: form.address.trim(), phone: form.phone.trim() }
  try {
    const saved = isEdit.value ? await updateBranch(props.branch.id, payload) : await createBranch(payload)
    emit('saved', saved, isEdit.value)
  } catch (error) {
    const code = errorCode(error)
    errorMessage.value = ERRORS[code] ?? `No se pudo guardar (${code}).`
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog :open="open" :title="title" @close="emit('close')">
    <form class="form" novalidate @submit.prevent="submit">
      <div class="field">
        <label for="branch-name">Nombre</label>
        <input id="branch-name" v-model="form.name" class="input" maxlength="100" :aria-invalid="Boolean(fieldErrors.name)" />
        <span v-if="fieldErrors.name" class="field-error">{{ fieldErrors.name }}</span>
      </div>

      <div class="field">
        <label for="branch-address">Dirección</label>
        <input
          id="branch-address"
          v-model="form.address"
          class="input"
          maxlength="200"
          :aria-invalid="Boolean(fieldErrors.address)"
        />
        <span v-if="fieldErrors.address" class="field-error">{{ fieldErrors.address }}</span>
      </div>

      <div class="field">
        <label for="branch-phone">Teléfono</label>
        <input
          id="branch-phone"
          v-model="form.phone"
          class="input"
          inputmode="tel"
          maxlength="20"
          :aria-invalid="Boolean(fieldErrors.phone)"
        />
        <span v-if="fieldErrors.phone" class="field-error">{{ fieldErrors.phone }}</span>
      </div>

      <section v-if="isEdit" class="service">
        <div>
          <p class="service-title">{{ branch.active ? 'Sucursal activa' : 'Sucursal inactiva' }}</p>
          <p class="service-note">
            {{ branch.active ? 'Aparece en el tablero y en los selectores.' : 'No aparece en el tablero ni se le puede asignar personal.' }}
          </p>
        </div>
        <button type="button" class="link" :class="{ danger: branch.active }" @click="emit('toggle', branch)">
          {{ branch.active ? 'Desactivar' : 'Activar' }}
        </button>
      </section>

      <p v-if="errorMessage" class="notice notice-error" role="alert">{{ errorMessage }}</p>

      <div class="actions">
        <button type="button" class="btn btn-secondary" @click="emit('close')">Cancelar</button>
        <button type="submit" class="btn btn-primary" :disabled="saving">
          {{ saving ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear sucursal' }}
        </button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.service {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--bg);
}

.service p {
  margin: 0;
}

.service-title {
  font-weight: 600;
}

.service-note {
  color: var(--ink-2);
  font-size: 13px;
}

.link {
  padding: 4px 0;
  border: none;
  background: none;
  color: var(--coral);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

.link:hover {
  text-decoration: underline;
}

.link.danger {
  color: var(--danger);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 4px;
}

@media (max-width: 480px) {
  .actions .btn {
    flex: 1;
  }
}
</style>
