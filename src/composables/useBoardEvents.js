import { onBeforeUnmount, ref } from 'vue'
import http, { getToken, notifyUnauthorized } from '@/api/http'

const MAX_BACKOFF_MS = 30_000

/**
 * Canal en tiempo real del tablero: GET /api/rooms/events (Server-Sent Events).
 * EventSource no deja enviar el token, así que se lee el flujo con fetch y se arma cada
 * evento a mano. El servidor solo avisa que algo cambió; los datos se piden por REST.
 *
 * onRefresh se llama al conectarse (board-ready) y en cada board-changed.
 */
export function useBoardEvents(onRefresh) {
  const live = ref(false) // true mientras el canal está abierto
  let controller = null
  let retryTimer = null
  let backoff = 2_000
  let stopped = true

  async function connect(branchId) {
    disconnect()
    stopped = false
    controller = new AbortController()
    const url = new URL('/api/rooms/events', http.defaults.baseURL)
    if (branchId) url.searchParams.set('branchId', branchId)

    try {
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${getToken()}`, Accept: 'text/event-stream' },
        signal: controller.signal,
        cache: 'no-store',
      })
      if (response.status === 401) return endSession('unauthorized')
      if (response.status === 403) return endSession('forbidden')
      if (!response.ok || !response.body) throw new Error(`http_${response.status}`)

      await read(response.body.getReader())
      // el servidor cierra la conexión cada pocos minutos: se reconecta enseguida
      scheduleReconnect(branchId, 0)
    } catch (error) {
      if (stopped || error.name === 'AbortError') return
      scheduleReconnect(branchId, backoff)
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS)
    } finally {
      live.value = false
    }
  }

  async function read(reader) {
    const decoder = new TextDecoder()
    let buffer = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (done) return
      buffer += decoder.decode(value, { stream: true }).replaceAll('\r\n', '\n')
      let end
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        handle(buffer.slice(0, end))
        buffer = buffer.slice(end + 2)
      }
    }
  }

  function handle(block) {
    let event = 'message'
    let data = ''
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) data += line.slice(5).trim()
    }
    if (event === 'board-ready') {
      live.value = true
      backoff = 2_000
      onRefresh(parse(data))
    } else if (event === 'board-changed') {
      onRefresh(parse(data))
    } else if (event === 'session-ended') {
      endSession(parse(data)?.code)
    }
    // heartbeat y board-error no necesitan acción: el cierre dispara la reconexión
  }

  function parse(data) {
    try {
      return JSON.parse(data)
    } catch {
      return null
    }
  }

  function endSession(code) {
    disconnect()
    if (code === 'unauthorized') notifyUnauthorized()
  }

  function scheduleReconnect(branchId, delay) {
    if (stopped) return
    clearTimeout(retryTimer)
    retryTimer = setTimeout(() => connect(branchId), delay)
  }

  function disconnect() {
    stopped = true
    clearTimeout(retryTimer)
    controller?.abort()
    controller = null
    live.value = false
  }

  onBeforeUnmount(disconnect)

  return { live, connect, disconnect }
}
