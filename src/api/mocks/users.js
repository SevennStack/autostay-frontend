import { apiError, delay, toPage } from './paging'

// Personal ficticio en memoria; se pierde al recargar
let nextId = 1
const users = [
  ['Administrador', 'admin', 'Administrador', 1],
  ['Lucía Méndez', 'lmendez', 'Gerente', null],
  ['Ana López', 'alopez', 'Recepcionista', 1],
  ['Jorge Pérez', 'jperez', 'Recepcionista', 2],
  ['María García', 'mgarcia', 'Camarera', 1],
  ['Rosa Pérez', 'rperez', 'Camarera', 3],
  ['Pedro Ramírez', 'pramirez', 'Cocina', 1],
].map(([fullName, username, role, branchId]) => ({
  id: nextId++,
  fullName,
  username,
  role,
  branchId,
  active: true,
  createdAt: new Date(Date.now() - nextId * 86_400_000).toISOString(),
}))
users[6].active = false

export function getUsers({ q, role, branchId, active, page = 0, size = 20 } = {}) {
  const text = (q ?? '').toLowerCase()
  const filtered = users
    .filter((u) => !text || u.fullName.toLowerCase().includes(text) || u.username.toLowerCase().includes(text))
    .filter((u) => !role || u.role === role)
    .filter((u) => !branchId || u.branchId === Number(branchId))
    .filter((u) => active === undefined || u.active === active)
    .sort((a, b) => a.username.localeCompare(b.username))
  return delay(toPage(filtered, { page, size }))
}

export function createUser({ fullName, username, role, branchId }) {
  if (users.some((u) => u.username === username)) return apiError(409, 'username_taken')
  const user = { id: nextId++, fullName, username, role, branchId: branchId ?? null, active: true, createdAt: new Date().toISOString() }
  users.push(user)
  return delay(user)
}

export function updateUser(id, { fullName, username, role, branchId }) {
  const user = users.find((u) => u.id === id)
  if (!user) return apiError(404, 'user_not_found')
  if (users.some((u) => u.username === username && u.id !== id)) return apiError(409, 'username_taken')
  Object.assign(user, { fullName, username, role, branchId: branchId ?? null })
  return delay(user)
}

export function setUserActive(id, active) {
  const user = users.find((u) => u.id === id)
  if (!user) return apiError(404, 'user_not_found')
  user.active = active
  return delay(user)
}
