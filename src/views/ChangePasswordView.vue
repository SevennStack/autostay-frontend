<script setup>
import { computed, reactive, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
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

const auth = useAuthStore()

// Requisitos que se van marcando mientras se escribe
const checks = computed(() => [
  { label: `Al menos ${MIN_LENGTH} caracteres`, ok: form.next.length >= MIN_LENGTH },
  { label: 'Distinta de la actual', ok: Boolean(form.next) && form.next !== form.current },
  { label: 'Las dos nuevas coinciden', ok: Boolean(form.confirm) && form.confirm === form.next },
])

// Fuerza aproximada: largo y variedad de caracteres
const strength = computed(() => {
  const v = form.next
  if (!v) return { level: 0, label: 'Escribe la nueva contraseña' }
  let score = v.length >= MIN_LENGTH ? 1 : 0
  if (v.length >= 12) score++
  if (/[a-z]/.test(v) && /[A-Z]/.test(v)) score++
  if (/\d/.test(v) && /[^A-Za-z0-9]/.test(v)) score++
  return [
    { level: 1, label: 'Muy corta' },
    { level: 1, label: 'Débil' },
    { level: 2, label: 'Aceptable' },
    { level: 3, label: 'Buena' },
    { level: 4, label: 'Muy buena' },
  ][score]
})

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

    <div class="pwd-layout">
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

    <aside class="panel side">
      <div class="who">
        <span class="avatar" aria-hidden="true">{{ (auth.user?.fullName ?? auth.user?.username ?? '?').charAt(0) }}</span>
        <div>
          <strong>{{ auth.user?.fullName ?? auth.user?.username }}</strong>
          <span class="muted">{{ auth.user?.username }}</span>
        </div>
      </div>

      <div class="meter">
        <div class="bars" :data-level="strength.level" aria-hidden="true">
          <span v-for="n in 4" :key="n"></span>
        </div>
        <p>{{ strength.label }}</p>
      </div>

      <ul class="reqs">
        <li v-for="c in checks" :key="c.label" :class="{ ok: c.ok }">{{ c.label }}</li>
      </ul>

      <p class="muted tip">
        Una frase corta con números es más fácil de recordar y más difícil de adivinar que una palabra suelta.
      </p>
    </aside>
    </div>
  </section>
</template>

<style scoped>
.password {
  max-width: 920px;
}

.pwd-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 20px;
  align-items: start;
}

.side {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.who {
  display: flex;
  align-items: center;
  gap: 12px;
}

.who div {
  display: flex;
  flex-direction: column;
}

.avatar {
  display: grid;
  width: 46px;
  height: 46px;
  place-items: center;
  border-radius: 50%;
  background: var(--crimson-soft);
  color: var(--ink);
  font-size: 20px;
  font-weight: 800;
  text-transform: uppercase;
}

.meter p {
  margin: 8px 0 0;
  font-weight: 700;
}

.bars {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}

.bars span {
  height: 6px;
  border-radius: 999px;
  background: var(--surface-2);
}

.bars[data-level='1'] span:nth-child(-n + 1) {
  background: var(--danger);
}

.bars[data-level='2'] span:nth-child(-n + 2) {
  background: var(--alert);
}

.bars[data-level='3'] span:nth-child(-n + 3),
.bars[data-level='4'] span {
  background: var(--ok);
}

.reqs {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.reqs li {
  position: relative;
  padding-left: 26px;
  color: var(--ink-2);
}

.reqs li::before {
  content: '';
  position: absolute;
  top: 4px;
  left: 0;
  width: 14px;
  height: 14px;
  border: 2px solid var(--line);
  border-radius: 50%;
}

.reqs li.ok {
  color: var(--ink);
}

.reqs li.ok::before {
  border-color: var(--ok);
  background: var(--ok);
}

.tip {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
}

@media (max-width: 820px) {
  .pwd-layout {
    grid-template-columns: 1fr;
  }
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
