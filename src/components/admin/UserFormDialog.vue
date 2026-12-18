<script setup>
import { computed, reactive, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import { createUser, updateUser } from '@/api/users'
import { errorCode } from '@/api/http'
import { ALL_ROLES, ROLES } from '@/config/roles'
import { shiftSummary } from '@/config/shifts'

const props = defineProps({
  open: { type: Boolean, default: false },
  user: { type: Object, default: null }, // null = crear
  branches: { type: Array, required: true },
  shifts: { type: Array, default: () => [] },
  currentUserId: { type: Number, default: null },
})

const emit = defineEmits(['close', 'saved'])

const USERNAME_PATTERN = /^[A-Za-z0-9]{4,20}$/
// Estos roles trabajan en una sucursal concreta y en un turno fijo
const BRANCH_ROLES = [ROLES.RECEPTIONIST, ROLES.HOUSEKEEPER, ROLES.KITCHEN]

const ERRORS = {
  username_taken: 'Ese nombre de usuario ya existe. Elige otro.',
  branch_not_found: 'La sucursal elegida ya no existe. Recarga la página.',
  staff_shift_not_found: 'El turno elegido ya no existe. Recarga la página.',
  cannot_change_own_role: 'No puedes cambiar tu propio rol.',
  user_not_found: 'El usuario ya no existe.',
  invalid_request: 'Revisa los datos del formulario.',
  network_error: 'No hay conexión con el servidor.',
}

const form = reactive({
  fullName: '',
  username: '',
  role: ROLES.RECEPTIONIST,
  branchId: null,
  staffShiftId: null,
  password: '',
})
const fieldErrors = reactive({ fullName: '', username: '', branchId: '', staffShiftId: '', password: '' })
const errorMessage = ref('')
const saving = ref(false)
const showPassword = ref(false)

const isEdit = computed(() => Boolean(props.user))
const isSelf = computed(() => isEdit.value && props.user.id === props.currentUserId)
const title = computed(() => (isEdit.value ? `Editar a ${props.user.fullName}` : 'Nuevo usuario'))
const needsBranch = computed(() => BRANCH_ROLES.includes(form.role))

watch(
  () => props.open,
  (open) => {
    if (!open) return
    form.fullName = props.user?.fullName ?? ''
    form.username = props.user?.username ?? ''
    form.role = props.user?.role ?? ROLES.RECEPTIONIST
    form.branchId = props.user?.branchId ?? props.branches[0]?.id ?? null
    form.staffShiftId = props.user?.staffShiftId ?? null
    form.password = ''
    showPassword.value = false
    Object.assign(fieldErrors, { fullName: '', username: '', branchId: '', staffShiftId: '', password: '' })
    errorMessage.value = ''
  },
)

// al pasar a un rol de sucursal, propone la primera para no dejarla vacía
// el turno no se propone: elegir uno equivocado pasaría desapercibido
watch(needsBranch, (required) => {
  if (required && !form.branchId) form.branchId = props.branches[0]?.id ?? null
  if (!required) form.staffShiftId = null
})

function validate() {
  fieldErrors.fullName = form.fullName.trim() ? '' : 'Escribe el nombre completo.'
  fieldErrors.username = USERNAME_PATTERN.test(form.username) ? '' : 'Solo letras y números, de 4 a 20 caracteres.'
  fieldErrors.branchId = needsBranch.value && !form.branchId ? 'Este rol necesita una sucursal.' : ''
  fieldErrors.staffShiftId = needsBranch.value && !form.staffShiftId ? 'Elige el turno en que trabaja.' : ''
  if (!isEdit.value || form.password) {
    fieldErrors.password = form.password.length >= 8 ? '' : 'Mínimo 8 caracteres.'
  } else {
    fieldErrors.password = ''
  }
  return !Object.values(fieldErrors).some(Boolean)
}

async function submit() {
  errorMessage.value = ''
  if (!validate()) return
  saving.value = true
  const payload = {
    fullName: form.fullName.trim(),
    username: form.username,
    role: form.role,
    branchId: form.branchId || null,
    staffShiftId: needsBranch.value ? form.staffShiftId : null,
  }
  // sin contraseña nueva el backend conserva la actual
  if (form.password) payload.password = form.password
  try {
    const saved = isEdit.value ? await updateUser(props.user.id, payload) : await createUser(payload)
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
    <form class="form" novalidate autocomplete="off" @submit.prevent="submit">
      <div class="field">
        <label for="user-name">Nombre completo</label>
        <input
          id="user-name"
          v-model="form.fullName"
          class="input"
          maxlength="150"
          :aria-invalid="Boolean(fieldErrors.fullName)"
        />
        <span v-if="fieldErrors.fullName" class="field-error">{{ fieldErrors.fullName }}</span>
      </div>

      <div class="field">
        <label for="user-username">Usuario</label>
        <input
          id="user-username"
          v-model.trim="form.username"
          class="input"
          maxlength="20"
          autocapitalize="off"
          spellcheck="false"
          :aria-invalid="Boolean(fieldErrors.username)"
        />
        <span v-if="fieldErrors.username" class="field-error">{{ fieldErrors.username }}</span>
        <span v-else class="hint">Distingue mayúsculas y minúsculas.</span>
      </div>

      <div class="row">
        <div class="field">
          <label for="user-role">Rol</label>
          <select id="user-role" v-model="form.role" class="input" :disabled="isSelf">
            <option v-for="role in ALL_ROLES" :key="role" :value="role">{{ role }}</option>
          </select>
          <span v-if="isSelf" class="hint">No puedes cambiar tu propio rol.</span>
        </div>
        <div class="field">
          <label for="user-branch">Sucursal</label>
          <select id="user-branch" v-model="form.branchId" class="input" :aria-invalid="Boolean(fieldErrors.branchId)">
            <option v-if="!needsBranch" :value="null">Todas las sucursales</option>
            <option v-for="branch in branches" :key="branch.id" :value="branch.id">{{ branch.name }}</option>
          </select>
          <span v-if="fieldErrors.branchId" class="field-error">{{ fieldErrors.branchId }}</span>
        </div>
      </div>

      <div v-if="needsBranch" class="field">
        <label for="user-shift">Turno</label>
        <select
          id="user-shift"
          v-model="form.staffShiftId"
          class="input"
          :aria-invalid="Boolean(fieldErrors.staffShiftId)"
        >
          <option :value="null" disabled>Elige un turno</option>
          <option v-for="shift in shifts" :key="shift.id" :value="shift.id">{{ shiftSummary(shift) }}</option>
        </select>
        <span v-if="fieldErrors.staffShiftId" class="field-error">{{ fieldErrors.staffShiftId }}</span>
        <span v-else class="hint">Los horarios se ajustan en Turnos.</span>
      </div>

      <div class="field">
        <label for="user-password">{{ isEdit ? 'Nueva contraseña' : 'Contraseña' }}</label>
        <div class="password">
          <input
            id="user-password"
            v-model="form.password"
            class="input"
            :type="showPassword ? 'text' : 'password'"
            maxlength="72"
            autocomplete="new-password"
            :aria-invalid="Boolean(fieldErrors.password)"
          />
          <button type="button" class="toggle" @click="showPassword = !showPassword">
            {{ showPassword ? 'Ocultar' : 'Mostrar' }}
          </button>
        </div>
        <span v-if="fieldErrors.password" class="field-error">{{ fieldErrors.password }}</span>
        <span v-else class="hint">
          {{ isEdit ? 'Déjala vacía para no cambiarla.' : 'Mínimo 8 caracteres. Entrégasela a la persona en privado.' }}
        </span>
      </div>

      <p v-if="isEdit" class="notice notice-warn">
        Si cambias el usuario, el rol, la sucursal o la contraseña, se cerrarán sus sesiones abiertas.
      </p>

      <p v-if="errorMessage" class="notice notice-error" role="alert">{{ errorMessage }}</p>

      <div class="actions">
        <button type="button" class="btn btn-secondary" @click="emit('close')">Cancelar</button>
        <button type="submit" class="btn btn-primary" :disabled="saving">
          {{ saving ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear usuario' }}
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

.row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.hint {
  color: var(--ink-2);
  font-size: 13px;
}

.password {
  position: relative;
}

.password .input {
  padding-right: 88px;
}

.toggle {
  position: absolute;
  top: 50%;
  right: 8px;
  transform: translateY(-50%);
  padding: 4px 10px;
  border: none;
  background: none;
  color: var(--ink-2);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.toggle:hover {
  color: var(--coral);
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
