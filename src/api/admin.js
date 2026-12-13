import http from './http'
import * as mock from './mocks/admin'

// Contrato en docs/contrato-api-admin-habitaciones.md
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

export async function getBranches() {
  if (useMocks) return mock.getBranches()
  const { data } = await http.get('/api/branches')
  return data
}

export async function getRoomTypes() {
  if (useMocks) return mock.getRoomTypes()
  const { data } = await http.get('/api/room-types')
  return data
}

export async function getAdminRooms(branchId) {
  if (useMocks) return mock.getAdminRooms(branchId)
  const { data } = await http.get('/api/admin/rooms', { params: { branchId } })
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

export async function getRates() {
  if (useMocks) return mock.getRates()
  const { data } = await http.get('/api/admin/rates')
  return data
}

export async function saveRates(rates) {
  if (useMocks) return mock.saveRates(rates)
  const { data } = await http.put('/api/admin/rates', rates)
  return data
}
