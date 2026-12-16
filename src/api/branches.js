import http, { cleanParams } from './http'
import * as mock from './mocks/admin'
import { getAdminRooms } from './admin'

// Administración de sucursales (solo Administrador): /api/admin/branches
// Con VITE_USE_MOCKS=true se usan datos simulados.
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

/** Página de sucursales. Filtros: q (nombre), page, size, sort (name | id), direction. */
export async function getAdminBranches(params) {
  if (useMocks) return mock.getAdminBranches(params)
  const { data } = await http.get('/api/admin/branches', { params: cleanParams(params) })
  return data
}

// { name, address, phone }
export async function createBranch(branch) {
  if (useMocks) return mock.createBranch(branch)
  const { data } = await http.post('/api/admin/branches', branch)
  return data
}

export async function updateBranch(id, changes) {
  if (useMocks) return mock.updateBranch(id, changes)
  const { data } = await http.put(`/api/admin/branches/${id}`, changes)
  return data
}

// Borrado físico: el backend responde 409 branch_in_use si tiene habitaciones, personal u otros registros
export async function deleteBranch(id) {
  if (useMocks) return mock.deleteBranch(id)
  await http.delete(`/api/admin/branches/${id}`)
}

// El backend no devuelve el conteo: se pide una página de 1 y se usa el total
export async function countActiveRooms(branchId) {
  const page = await getAdminRooms({ branchId, active: true, size: 1 })
  return page.totalElements
}
