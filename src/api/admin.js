import http, { cleanParams } from './http'
import * as mock from './mocks/admin'

// Endpoints de /api/admin/rooms (ya publicados en el backend).
// Con VITE_USE_MOCKS=true se usan datos simulados.
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

/**
 * Página de habitaciones para administración.
 * Filtros: branchId, roomTypeId, status, active (omitir = todas), q (número o garaje), page, size.
 */
export async function getAdminRooms(params) {
  if (useMocks) return mock.getAdminRooms(params)
  const { data } = await http.get('/api/admin/rooms', { params: cleanParams(params) })
  return data
}

export async function createRoom(room) {
  if (useMocks) return mock.createRoom(room)
  const { data } = await http.post('/api/admin/rooms', room)
  return data
}

export async function updateRoom(id, changes) {
  if (useMocks) return mock.updateRoom(id, changes)
  const { data } = await http.put(`/api/admin/rooms/${id}`, changes)
  return data
}

export async function setRoomActive(id, active) {
  if (useMocks) return mock.setRoomActive(id, active)
  const { data } = await http.patch(`/api/admin/rooms/${id}/active`, { active })
  return data
}

export async function startMaintenance(id, note) {
  if (useMocks) return mock.startMaintenance(id, note)
  const { data } = await http.post(`/api/admin/rooms/${id}/maintenance`, { note })
  return data
}

export async function endMaintenance(id) {
  if (useMocks) return mock.endMaintenance(id)
  const { data } = await http.delete(`/api/admin/rooms/${id}/maintenance`)
  return data
}

// Las tarifas todavía no tienen endpoint en el backend: siempre usan datos simulados.
// Contrato propuesto en docs/contrato-api-admin-habitaciones.md
export const RATES_CONNECTED = false

export async function getRates() {
  if (!RATES_CONNECTED || useMocks) return mock.getRates()
  const { data } = await http.get('/api/admin/rates')
  return data
}

export async function saveRates(rates) {
  if (!RATES_CONNECTED || useMocks) return mock.saveRates(rates)
  const { data } = await http.put('/api/admin/rates', rates)
  return data
}
