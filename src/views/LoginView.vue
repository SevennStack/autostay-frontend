<script setup>
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { errorCode } from '@/api/http'
import { homeFor } from '@/config/navigation'
import LogoMark from '@/components/LogoMark.vue'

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
    // y solo si el rol puede verla: quien entra después de otro rol va a su inicio, no a "Sin acceso"
    const roles = isInternal ? router.resolve(redirect).meta.roles : null
    const allowed = isInternal && (!roles || roles.includes(auth.role))
    const target = allowed ? redirect : homeFor(auth.role)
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
    <span class="glow glow-1" aria-hidden="true"></span>
    <span class="glow glow-2" aria-hidden="true"></span>
    <span class="glow glow-3" aria-hidden="true"></span>

    <main class="main">
      <form class="card" novalidate @submit.prevent="submit">
        <div class="logo">
          <LogoMark />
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
  position: relative;
  min-height: 100vh;
  overflow: hidden;
  background: var(--bg);
}

/* luces difusas de fondo */
.glow {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  filter: blur(20px);
}

.glow-1 {
  top: -18%;
  right: -10%;
  width: 640px;
  height: 640px;
  background: radial-gradient(circle, rgba(232, 51, 111, 0.45), transparent 65%);
}

.glow-2 {
  bottom: -25%;
  left: -12%;
  width: 600px;
  height: 600px;
  background: radial-gradient(circle, rgba(150, 20, 80, 0.5), transparent 65%);
}

.glow-3 {
  top: 30%;
  left: 40%;
  width: 360px;
  height: 360px;
  background: radial-gradient(circle, rgba(255, 143, 122, 0.16), transparent 70%);
}

.main {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  padding: 32px 16px;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 20px;
  width: 100%;
  max-width: 420px;
  padding: 40px;
  border: 1px solid var(--line);
  border-radius: 22px;
  background: var(--glass);
  backdrop-filter: blur(14px);
  box-shadow: 0 30px 80px -30px rgba(0, 0, 0, 0.7);
}

.logo {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 20px;
  font-weight: 700;
}

.card h1 {
  font-size: 30px;
}

.sub {
  margin: 6px 0 0;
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
  font-weight: 600;
  cursor: pointer;
}

.toggle:hover {
  color: var(--coral);
}

.btn {
  margin-top: 4px;
}

.help {
  margin: 0;
  color: var(--ink-2);
  font-size: 14px;
}

@media (max-width: 520px) {
  .card {
    padding: 28px 22px;
  }
}
</style>
