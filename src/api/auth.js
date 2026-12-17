import http from './http'

export async function login(username, password) {
  const { data } = await http.post('/api/auth/login', { username, password })
  return data.token
}

export async function getCurrentUser() {
  const { data } = await http.get('/api/auth/me')
  return data
}

// Renueva la sesión; el backend devuelve la nueva fecha de expiración
export async function registerActivity() {
  const { data } = await http.post('/api/auth/activity')
  return data.expiresAt
}

export async function logout() {
  await http.post('/api/auth/logout')
}

// El backend todavía no publica el cambio de contraseña propio. Mientras
// PASSWORD_CONNECTED sea false se simula la respuesta. Contrato en docs/contrato-api-contrasena.md
export const PASSWORD_CONNECTED = false

/**
 * Cambia la contraseña del usuario autenticado. 204 sin cuerpo.
 * 400 invalid_current_password, 400 password_too_short, 400 password_unchanged
 */
export async function changePassword(currentPassword, newPassword) {
  if (!PASSWORD_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true') {
    await new Promise((resolve) => setTimeout(resolve, 300))
    if (currentPassword === newPassword) {
      const error = new Error('password_unchanged')
      error.response = { status: 400, data: { code: 'password_unchanged' } }
      throw error
    }
    return
  }
  await http.post('/api/auth/password', { currentPassword, newPassword })
}
