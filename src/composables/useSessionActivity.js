import { onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const EVENTS = ['pointerdown', 'keydown', 'touchstart']
const PING_INTERVAL_MS = 60_000
const CHECK_INTERVAL_MS = 15_000

// El backend solo renueva la sesión con POST /api/auth/activity.
// Avisamos como máximo una vez por minuto mientras el usuario interactúa,
// y si pasa la fecha de expiración sin actividad mandamos al login.
export function useSessionActivity() {
  const auth = useAuthStore()
  const router = useRouter()
  let lastPing = Date.now()
  let pinging = false
  let timer = null

  async function onActivity() {
    if (pinging || Date.now() - lastPing < PING_INTERVAL_MS) return
    pinging = true
    try {
      await auth.refreshExpiration()
      lastPing = Date.now()
    } catch {
      // un 401 lo maneja el interceptor de http.js
    } finally {
      pinging = false
    }
  }

  function checkExpiration() {
    if (auth.expiresAt && Date.now() >= auth.expiresAt) {
      auth.clear()
      router.push({ name: 'login', query: { motivo: 'expirada' } })
    }
  }

  onMounted(() => {
    EVENTS.forEach((name) => window.addEventListener(name, onActivity, { passive: true }))
    timer = setInterval(checkExpiration, CHECK_INTERVAL_MS)
    // al recargar la página no sabemos la expiración: la pedimos de nuevo
    if (!auth.expiresAt) auth.refreshExpiration().catch(() => {})
  })

  onUnmounted(() => {
    EVENTS.forEach((name) => window.removeEventListener(name, onActivity))
    clearInterval(timer)
  })
}
