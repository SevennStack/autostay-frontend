<script setup>
import { computed, reactive, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import { createRoom, updateRoom } from '@/api/admin'
import { errorCode } from '@/api/http'
import { ROOM_STATUS } from '@/config/rooms'

const props = defineProps({
  open: { type: Boolean, default: false },
  room: { type: Object, default: null }, // null = crear
  branch: { type: Object, required: true },
  roomTypes: { type: Array, required: true },
})

const emit = defineEmits(['close', 'saved', 'action'])

const CODE_PATTERN = /^[A-Za-z0-9-]{1,10}$/
const ERRORS = {
  room_in_use: 'No se puede editar una habitación ocupada o reservada.',
  invalid_room_type: 'El tipo elegido ya no existe. Recarga la página.',
  branch_not_found: 'La sucursal ya no existe. Recarga la página.',
  room_not_found: 'La habitación ya no existe.',
  room_number_taken: 'Ya existe una habitación con ese número en esta sucursal.',
  garage_number_taken: 'Ese garaje ya está asignado a otra habitación de esta sucursal.',
  invalid_request: 'Revisa los datos del formulario.',
  network_error: 'No hay conexión con el servidor.',
}

const form = reactive({ number: '', garageNumber: '', roomTypeId: null })
const fieldErrors = reactive({ number: '', garageNumber: '', roomTypeId: '' })
const errorMessage = ref('')
const saving = ref(false)

const isEdit = computed(() => Boolean(props.room))
// el backend no deja editar una habitación ocupada o reservada
const locked = computed(() => isEdit.value && ['OCCUPIED', 'RESERVED'].includes(props.room.status))
const canDeactivate = computed(() => !['OCCUPIED', 'RESERVED', 'CLEANING'].includes(props.room?.status))
const title = computed(() => (isEdit.value ? `Editar habitación ${props.room.number}` : 'Nueva habitación'))

const statusLabel = computed(() => {
  if (!props.room) return ''
  if (!props.room.active) return 'Inactiva'
  return ROOM_STATUS[props.room.status]?.label ?? props.room.status
})

watch(
  () => props.open,
  (open) => {
    if (!open) return
    form.number = props.room?.number ?? ''
    form.garageNumber = props.room?.garageNumber ?? ''
    form.roomTypeId = props.room?.roomTypeId ?? props.roomTypes[0]?.id ?? null
    Object.assign(fieldErrors, { number: '', garageNumber: '', roomTypeId: '' })
    errorMessage.value = ''
  },
)

function validate() {
  fieldErrors.number = CODE_PATTERN.test(form.number) ? '' : 'Usa de 1 a 10 letras, números o guiones.'
  fieldErrors.garageNumber = CODE_PATTERN.test(form.garageNumber) ? '' : 'Usa de 1 a 10 letras, números o guiones.'
  fieldErrors.roomTypeId = form.roomTypeId ? '' : 'Elige un tipo.'
  return !fieldErrors.number && !fieldErrors.garageNumber && !fieldErrors.roomTypeId
}

async function submit() {
  errorMessage.value = ''
  if (!validate()) return
  saving.value = true
  const payload = { number: form.number, garageNumber: form.garageNumber, roomTypeId: form.roomTypeId }
  try {
    const saved = isEdit.value
      ? await updateRoom(props.room.id, payload)
      : await createRoom({ ...payload, branchId: props.branch.id })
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
      <p class="branch">{{ branch.name }}</p>
      <p v-if="locked" class="notice notice-warn">
        Está {{ room.status === 'OCCUPIED' ? 'ocupada' : 'reservada' }}: podrás editarla cuando quede libre.
      </p>

      <div class="row">
        <div class="field">
          <label for="room-number">Número</label>
          <input
            id="room-number" :disabled="locked"
            v-model.trim="form.number"
            class="input"
            maxlength="10"
            autocomplete="off"
            :aria-invalid="Boolean(fieldErrors.number)"
          />
          <span v-if="fieldErrors.number" class="field-error">{{ fieldErrors.number }}</span>
        </div>
        <div class="field">
          <label for="room-garage">Garaje</label>
          <input
            id="room-garage" :disabled="locked"
            v-model.trim="form.garageNumber"
            class="input"
            maxlength="10"
            autocomplete="off"
            :aria-invalid="Boolean(fieldErrors.garageNumber)"
          />
          <span v-if="fieldErrors.garageNumber" class="field-error">{{ fieldErrors.garageNumber }}</span>
        </div>
      </div>

      <div class="field">
        <label for="room-type">Tipo</label>
        <select id="room-type" :disabled="locked" v-model="form.roomTypeId" class="input">
          <option v-for="type in roomTypes" :key="type.id" :value="type.id">
            {{ type.name }}: {{ type.description }}
          </option>
        </select>
        <span v-if="fieldErrors.roomTypeId" class="field-error">{{ fieldErrors.roomTypeId }}</span>
      </div>

      <p v-if="errorMessage" class="notice notice-error" role="alert">{{ errorMessage }}</p>

      <section v-if="isEdit" class="service">
        <div>
          <p class="service-title">Estado: {{ statusLabel }}</p>
          <p v-if="room.maintenanceNote && room.active" class="service-note">{{ room.maintenanceNote }}</p>
          <p v-else-if="room.active && room.status !== 'AVAILABLE' && room.status !== 'MAINTENANCE'" class="service-note">
            Solo se puede sacar de servicio cuando está libre.
          </p>
        </div>
        <div class="service-actions">
          <template v-if="room.active">
            <button
              v-if="room.status === 'MAINTENANCE'"
              type="button"
              class="link"
              @click="emit('action', 'restore', room)"
            >
              Devolver a servicio
            </button>
            <button
              v-else
              type="button"
              class="link"
              :disabled="room.status !== 'AVAILABLE'"
              @click="emit('action', 'maintenance', room)"
            >
              Sacar de servicio
            </button>
            <button
              type="button"
              class="link danger"
              :disabled="!canDeactivate"
              :title="canDeactivate ? '' : 'No se puede desactivar mientras está ocupada, reservada o en limpieza'"
              @click="emit('action', 'deactivate', room)"
            >
              Desactivar
            </button>
          </template>
          <button v-else type="button" class="link" @click="emit('action', 'activate', room)">Activar</button>
        </div>
      </section>

      <div class="actions">
        <button type="button" class="btn btn-secondary" @click="emit('close')">Cancelar</button>
        <button type="submit" class="btn btn-primary" :disabled="saving || locked">
          {{ saving ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear habitación' }}
        </button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.branch {
  margin: -8px 0 0;
  color: var(--ink-2);
}

.row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.service {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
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

.service-actions {
  display: flex;
  gap: 14px;
}

.link {
  padding: 4px 0;
  border: none;
  background: none;
  color: var(--coral);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.link:hover:not(:disabled) {
  text-decoration: underline;
}

.link:disabled {
  color: var(--ink-2);
  opacity: 0.5;
  cursor: not-allowed;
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
  .row {
    grid-template-columns: 1fr;
  }

  .actions .btn {
    flex: 1;
  }
}
</style>
