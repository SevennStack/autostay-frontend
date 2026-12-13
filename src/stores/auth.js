import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import * as authApi from '@/api/auth'
import { setToken } from '@/api/http'

const TOKEN_KEY = 'autostay.token'

// sessionStorage: el token se pierde al cerrar la pestaña
function readStoredToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

function storeToken(value) {
  try {
    if (value) sessionStorage.setItem(TOKEN_KEY, value)
    else sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    // sin almacenamiento disponible: el token queda solo en memoria
  }
}

export const useAuthStore = defineStore('auth', () => {
  const token = ref(readStoredToken())
  const user = ref(null)
  const expiresAt = ref(null)

  setToken(token.value)

  const isLoggedIn = computed(() => Boolean(token.value))
  const role = computed(() => user.value?.role ?? null)

  async function login(username, password) {
    const newToken = await authApi.login(username, password)
    token.value = newToken
    storeToken(newToken)
    setToken(newToken)
    await Promise.all([loadUser(), refreshExpiration()])
  }

  async function loadUser() {
    user.value = await authApi.getCurrentUser()
  }

  async function refreshExpiration() {
    const value = await authApi.registerActivity()
    expiresAt.value = new Date(value).getTime()
  }

  async function logout() {
    try {
      if (token.value) await authApi.logout()
    } catch {
      // si el token ya no era válido igual se limpia la sesión local
    } finally {
      clear()
    }
  }

  function clear() {
    token.value = null
    user.value = null
    expiresAt.value = null
    storeToken(null)
    setToken(null)
  }

  return { token, user, expiresAt, isLoggedIn, role, login, loadUser, refreshExpiration, logout, clear }
})
