import { onBeforeUnmount, onMounted, ref } from 'vue'
import http, { getToken, notifyUnauthorized } from '@/api/http'

const MAX_BACKOFF_MS = 30_000

/**
 * Canal en tiempo real de la cola de limpieza (WebSocket /ws/housekeeping).
 * El token va en el primer mensaje, nunca en la URL. El servidor solo avisa que la cola
 * cambió (y a quién le asignó una habitación); los datos se vuelven a pedir por REST.
 *
 * onChange({ assignedHousekeeperId }) se llama al conectarse y en cada cambio.
 */
export function useHousekeepingSocket(onChange) {
  const live = ref(false)
  const userId = ref(null)
  let socket = null
  let retryTimer = null
  let backoff = 2_000
  let stopped = false

  function url() {
    const base = new URL(http.defaults.baseURL)
    base.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:'
    base.pathname = '/ws/housekeeping'
    return base.toString()
  }

  function connect() {
    if (stopped || import.meta.env.VITE_USE_MOCKS === 'true') return
    socket = new WebSocket(url())
    socket.onopen = () => socket.send(JSON.stringify({ type: 'auth', token: getToken() }))
    socket.onmessage = (event) => {
      let data
      try {
        data = JSON.parse(event.data)
      } catch {
        return
      }
      if (data.type === 'ready') {
        live.value = true
        backoff = 2_000
        userId.value = data.userId
        onChange({ assignedHousekeeperId: null })
      } else if (data.type === 'cleaning-changed') {
        onChange({ assignedHousekeeperId: data.assignedHousekeeperId })
      } else if (data.type === 'session-ended') {
        stopped = true
        if (data.code === 'unauthorized') notifyUnauthorized()
      }
    }
    socket.onclose = () => {
      live.value = false
      if (stopped) return
      clearTimeout(retryTimer)
      retryTimer = setTimeout(connect, backoff)
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS)
    }
  }

  onMounted(connect)
  onBeforeUnmount(() => {
    stopped = true
    clearTimeout(retryTimer)
    socket?.close()
  })

  return { live, userId }
}
