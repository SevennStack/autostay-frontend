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
