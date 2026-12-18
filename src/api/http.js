import axios from 'axios'

const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8080',
  timeout: 10000,
})

let token = null
let onUnauthorized = () => {}

export function setToken(value) {
  token = value
}

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler
}

// Para conexiones que no pasan por axios (el canal de eventos del tablero)
export function getToken() {
  return token
}

export function notifyUnauthorized() {
  onUnauthorized()
}

http.interceptors.request.use((config) => {
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

http.interceptors.response.use(
  (response) => response,
  (error) => {
    // En el login un 401 significa credenciales incorrectas, no sesión vencida
    const isLogin = error.config?.url === '/api/auth/login'
    if (error.response?.status === 401 && !isLogin) {
      onUnauthorized()
    }
    return Promise.reject(error)
  },
)

// El backend responde los errores como { "code": "..." }
export function errorCode(error) {
  if (!error.response) return 'network_error'
  return error.response.data?.code || `http_${error.response.status}`
}

// Quita los filtros vacíos para no mandar "?q=&role=" al backend
export function cleanParams(params) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ''),
  )
}

export default http
