<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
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

// Reloj del panel izquierdo
const now = ref(new Date())
let clock = null
onMounted(() => {
  clock = setInterval(() => (now.value = new Date()), 1000)
})
onUnmounted(() => clearInterval(clock))

const time = computed(() =>
  now.value.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit', hour12: false }),
)
const date = computed(() => {
  const text = now.value.toLocaleDateString('es-GT', { weekday: 'long', day: 'numeric', month: 'long' })
  return text.charAt(0).toUpperCase() + text.slice(1)
})
</script>

<template>
  <div class="login">
    <aside class="side">
      <p class="brand">AutoStay</p>
      <div>
        <p class="clock">{{ time }}</p>
        <p class="date">{{ date }}</p>
      </div>
    </aside>

    <main class="main">
      <form class="form" novalidate @submit.prevent="submit">
        <p class="brand brand-mobile">AutoStay</p>
        <h1>Iniciar sesión</h1>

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
}

.side {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  width: 42%;
  max-width: 540px;
  padding: 56px;
  background: var(--night);
  color: #fff;
}

.side p {
  margin: 0;
}

.brand {
  margin: 0;
  font-family: var(--display);
  font-size: 40px;
  font-weight: 500;
  letter-spacing: -0.01em;
}

.clock {
  color: var(--brass);
  font-family: var(--display);
  font-size: 112px;
  font-weight: 400;
  line-height: 0.9;
  font-variant-numeric: lining-nums tabular-nums;
}

.date {
  margin-top: 14px !important;
  color: var(--night-text);
  font-size: 17px;
}

.main {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32px 16px;
}

.form {
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: 100%;
  max-width: 360px;
}

.form h1 {
  margin-bottom: 6px;
  font-size: 34px;
}

.password {
  position: relative;
}

.password .input {
  padding-right: 84px;
}

.toggle {
  position: absolute;
  top: 50%;
  right: 8px;
  transform: translateY(-50%);
  padding: 4px 8px;
  border: none;
  background: none;
  color: var(--ink-2);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}

.toggle:hover {
  color: var(--ink);
}

.btn {
  margin-top: 6px;
}

.help {
  margin: 0;
  color: var(--ink-2);
  font-size: 14px;
}

.brand-mobile {
  display: none;
  color: var(--night);
  font-size: 30px;
}

@media (max-width: 820px) {
  .side {
    display: none;
  }

  .brand-mobile {
    display: block;
  }
}
</style>
