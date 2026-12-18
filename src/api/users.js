import http, { cleanParams } from './http'
import * as mock from './mocks/users'

// Endpoints de /api/admin/users (solo Administrador).
// Con VITE_USE_MOCKS=true se usan datos simulados.
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

/**
 * Página de usuarios. Filtros: q (nombre o usuario), role, branchId, staffShiftId,
 * active (omitir = todos), page, size, sort, direction.
 */
export async function getUsers(params) {
  if (useMocks) return mock.getUsers(params)
  const { data } = await http.get('/api/admin/users', { params: cleanParams(params) })
  return data
}

// { fullName, username, password, role, branchId, staffShiftId }. staffShiftId solo en Recepcionista, Camarera y Cocina
export async function createUser(user) {
  if (useMocks) return mock.createUser(user)
  const { data } = await http.post('/api/admin/users', user)
  return data
}

// { fullName, username, role, branchId, staffShiftId, password? }. Sin password se conserva la actual;
// staffShiftId null quita el turno. 404 staff_shift_not_found si el turno no existe
export async function updateUser(id, changes) {
  if (useMocks) return mock.updateUser(id, changes)
  const { data } = await http.put(`/api/admin/users/${id}`, changes)
  return data
}

// Desactivar cierra todas las sesiones del usuario
export async function setUserActive(id, active) {
  if (useMocks) return mock.setUserActive(id, active)
  const { data } = await http.patch(`/api/admin/users/${id}/active`, { active })
  return data
}
