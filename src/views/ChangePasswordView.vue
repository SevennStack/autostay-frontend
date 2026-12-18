<script setup>
import { reactive, ref } from 'vue'
import { PASSWORD_CONNECTED, changePassword } from '@/api/auth'
import { errorCode } from '@/api/http'

const MIN_LENGTH = 8

const ERRORS = {
  invalid_current_password: 'La contraseña actual no es correcta.',
  password_too_short: `La nueva contraseña debe tener al menos ${MIN_LENGTH} caracteres.`,
  password_unchanged: 'La nueva contraseña debe ser distinta de la actual.',
  network_error: 'No hay conexión con el servidor.',
}

const form = reactive({ current: '', next: '', confirm: '' })
const errors = reactive({ current: '', next: '', confirm: '' })
const message = ref({ type: '', text: '' })
const saving = ref(false)
const show = ref(false)

function validate() {
  errors.current = form.current ? '' : 'Escribe tu contraseña actual.'
  errors.next = form.next.length >= MIN_LENGTH ? '' : ERRORS.password_too_short
  errors.confirm = form.confirm === form.next ? '' : 'Las dos contraseñas nuevas no coinciden.'
  return !errors.current && !errors.next && !errors.confirm
}

async function submit() {
  message.value = { type: '', text: '' }
  if (!validate()) return
  saving.value = true
  try {
    await changePassword(form.current, form.next)
    message.value = { type: 'ok', text: 'Contraseña actualizada. Úsala la próxima vez que inicies sesión.' }
    Object.assign(form, { current: '', next: '', confirm: '' })
  } catch (e) {
    const code = errorCode(e)
    message.value = { type: 'error', text: ERRORS[code] ?? `No se pudo cambiar la contraseña (${code}).` }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="page password">
    <header class="page-head">
      <div>
        <h1>Cambiar contraseña</h1>
        <p class="page-sub">Mínimo {{ MIN_LENGTH }} caracteres. Se guarda cifrada; nadie más puede verla.</p>
      </div>
    </header>

    <p v-if="!PASSWORD_CONNECTED" class="notice notice-warn">
      Vista previa: el backend todavía no publica el cambio de contraseña, así que no se guarda. Mientras tanto, el
      administrador puede asignarla desde Usuarios.
    </p>

    <form class="panel form" novalidate @submit.prevent="submit">
      <div class="field">
        <label for="pwd-current">Contraseña actual</label>
        <input
          id="pwd-current"
          v-model="form.current"
          class="input"
          :type="show ? 'text' : 'password'"
          autocomplete="current-password"
          :aria-invalid="Boolean(errors.current)"
        />
        <span v-if="errors.current" class="field-error">{{ errors.current }}</span>
      </div>
      <div class="field">
        <label for="pwd-new">Nueva contraseña</label>
        <input
          id="pwd-new"
          v-model="form.next"
          class="input"
          :type="show ? 'text' : 'password'"
          autocomplete="new-password"
          :aria-invalid="Boolean(errors.next)"
        />
        <span v-if="errors.next" class="field-error">{{ errors.next }}</span>
      </div>
      <div class="field">
        <label for="pwd-confirm">Repite la nueva contraseña</label>
        <input
          id="pwd-confirm"
          v-model="form.confirm"
          class="input"
          :type="show ? 'text' : 'password'"
          autocomplete="new-password"
          :aria-invalid="Boolean(errors.confirm)"
        />
        <span v-if="errors.confirm" class="field-error">{{ errors.confirm }}</span>
      </div>

      <label class="check">
        <input v-model="show" type="checkbox" />
        Mostrar contraseñas
      </label>

      <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
        {{ message.text }}
      </p>

      <button type="submit" class="btn btn-primary" :disabled="saving">
        {{ saving ? 'Guardando…' : 'Cambiar contraseña' }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.password {
  max-width: 520px;
}

.form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.form p {
  margin: 0;
}

.check {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  font-weight: 600;
}

.check input {
  width: 18px;
  height: 18px;
  accent-color: var(--crimson);
}
</style>
