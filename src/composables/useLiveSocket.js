import { onBeforeUnmount, onMounted, ref } from 'vue'
import http, { getToken, notifyUnauthorized } from '@/api/http'

const MAX_BACKOFF_MS = 30_000

/**
 * Canal en tiempo real autenticado (WebSocket). El token va en el primer mensaje, nunca en
 * la URL. El servidor solo avisa que algo cambió; los datos se vuelven a pedir por REST.
 *
 * onEvent(data | null) se llama con null al conectarse y con el mensaje en cada aviso del tipo
 * `eventType`. Con enabled: false no se conecta (para pantallas compartidas entre roles).
 */
export function useLiveSocket(path, eventType, onEvent, { enabled = true } = {}) {
  const live = ref(false)
  const userId = ref(null)
  let socket = null
  let retryTimer = null
  let backoff = 2_000
  let stopped = false

  function url() {
    const base = new URL(http.defaults.baseURL)
    base.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:'
    base.pathname = path
    return base.toString()
  }

  function connect() {
    if (stopped || !enabled || import.meta.env.VITE_USE_MOCKS === 'true') return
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
        onEvent(null)
      } else if (data.type === eventType) {
        onEvent(data)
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
