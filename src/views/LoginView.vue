<script setup>
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { errorCode } from '@/api/http'
import { homeFor } from '@/config/navigation'

const USERNAME_PATTERN = /^[A-Za-z0-9]{4,20}$/

const ERROR_MESSAGES = {
  invalid_credentials:
    'Usuario o contraseña incorrectos. Después de 5 intentos fallidos la cuenta se bloquea 10 minutos.',
  invalid_request: 'Revisa el usuario y la contraseña.',
  network_error: 'No hay conexión con el servidor. Verifica que el backend esté encendido.',
}

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const form = reactive({ username: '', password: '' })
const fieldErrors = reactive({ username: '', password: '' })
const errorMessage = ref('')
const loading = ref(false)
const showPassword = ref(false)

const sessionExpired = computed(() => route.query.motivo === 'expirada' && !errorMessage.value)

function validate() {
  fieldErrors.username = ''
  fieldErrors.password = ''
  if (!form.username) fieldErrors.username = 'Ingresa tu usuario.'
  else if (!USERNAME_PATTERN.test(form.username))
    fieldErrors.username = 'Solo letras y números, de 4 a 20 caracteres.'
  if (!form.password) fieldErrors.password = 'Ingresa tu contraseña.'
  return !fieldErrors.username && !fieldErrors.password
}

async function submit() {
  errorMessage.value = ''
  if (!validate()) return
  loading.value = true
  try {
    await auth.login(form.username, form.password)
    const redirect = route.query.redirect
    // solo rutas internas, nunca una URL externa
    const isInternal =
      typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')
    const target = isInternal ? redirect : homeFor(auth.role)
    await router.replace(target)
  } catch (error) {
    const code = errorCode(error)
    errorMessage.value = ERROR_MESSAGES[code] ?? 'Ocurrió un error inesperado. Intenta de nuevo.'
    form.password = ''
    auth.clear()
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login">
    <aside class="art">
      <div class="logo">
        <span class="logo-mark">A</span>
        AutoStay
      </div>
      <div class="pitch">
        <h2>Todo tu autohotel en un solo lugar</h2>
        <p>Habitaciones, cobros, limpieza y pedidos de las tres sucursales.</p>
      </div>
    </aside>

    <main class="main">
      <form class="form" novalidate @submit.prevent="submit">
        <div class="logo logo-mobile">
          <span class="logo-mark">A</span>
          AutoStay
        </div>

        <div>
          <h1>Inicia sesión</h1>
          <p class="sub">Usa el usuario que te asignó el administrador.</p>
        </div>

        <p v-if="sessionExpired" class="notice notice-warn">
          Tu sesión se cerró por inactividad. Vuelve a ingresar.
        </p>

        <div class="field">
          <label for="username">Usuario</label>
          <input
            id="username"
            v-model.trim="form.username"
            class="input"
            type="text"
            autocomplete="username"
            autocapitalize="off"
            spellcheck="false"
            maxlength="20"
            autofocus
            :aria-invalid="Boolean(fieldErrors.username)"
          />
          <span v-if="fieldErrors.username" class="field-error">{{ fieldErrors.username }}</span>
        </div>

        <div class="field">
          <label for="password">Contraseña</label>
          <div class="password">
            <input
              id="password"
              v-model="form.password"
              class="input"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="current-password"
              maxlength="72"
              :aria-invalid="Boolean(fieldErrors.password)"
            />
            <button type="button" class="toggle" @click="showPassword = !showPassword">
              {{ showPassword ? 'Ocultar' : 'Mostrar' }}
            </button>
          </div>
          <span v-if="fieldErrors.password" class="field-error">{{ fieldErrors.password }}</span>
        </div>

        <p v-if="errorMessage" class="notice notice-error" role="alert">{{ errorMessage }}</p>

        <button class="btn btn-primary btn-block" type="submit" :disabled="loading">
          {{ loading ? 'Entrando…' : 'Entrar' }}
        </button>

        <p class="help">¿Olvidaste tu contraseña? Pide al administrador que la restablezca.</p>
      </form>
    </main>
  </div>
</template>

<style scoped>
.login {
  display: flex;
  min-height: 100vh;
  background: var(--surface);
}

.art {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  width: 52%;
  padding: 48px;
  background: var(--sunset);
  color: #fff;
}

.logo {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 20px;
  font-weight: 700;
}

.art .logo-mark {
  background: rgba(255, 255, 255, 0.22);
  backdrop-filter: blur(6px);
}

.pitch h2 {
  max-width: 420px;
  font-size: 40px;
  line-height: 1.12;
}

.pitch p {
  max-width: 380px;
  margin: 14px 0 0;
  font-size: 17px;
  opacity: 0.9;
}

.main {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px 20px;
}

.form {
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: 100%;
  max-width: 380px;
}

.form h1 {
  font-size: 32px;
}

.sub {
  margin: 6px 0 4px;
  color: var(--ink-2);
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
  border-radius: 8px;
  background: none;
  color: var(--ink-2);
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}

.toggle:hover {
  color: var(--rose);
}

.btn {
  margin-top: 4px;
}

.help {
  margin: 0;
  color: var(--ink-2);
  font-size: 14px;
}

.logo-mobile {
  display: none;
  color: var(--ink);
}

.logo-mobile .logo-mark {
  background: var(--sunset);
  color: #fff;
}

@media (max-width: 860px) {
  .art {
    display: none;
  }

  .logo-mobile {
    display: flex;
  }
}
</style>
