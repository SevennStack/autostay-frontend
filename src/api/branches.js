import http, { cleanParams } from './http'
import * as mock from './mocks/admin'

// Administración de sucursales (solo Administrador).
// El backend todavía no publica estos endpoints: mientras BRANCHES_CONNECTED sea false
// se usan datos simulados. Contrato en docs/contrato-api-sucursales.md
export const BRANCHES_CONNECTED = false
const useMocks = !BRANCHES_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

/** Página de sucursales. Filtros: q (nombre), active (omitir = todas), page, size. */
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

export async function setBranchActive(id, active) {
  if (useMocks) return mock.setBranchActive(id, active)
  const { data } = await http.patch(`/api/admin/branches/${id}/active`, { active })
  return data
}
