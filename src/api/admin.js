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

// Tarifas vigentes: tipos, turnos, precios, hora extra y recargo por día
export async function getRates() {
  if (useMocks) return mock.getRates()
  const { data } = await http.get('/api/admin/rates')
  return data
}

// Hay que mandar todos los pares tipo-turno, la hora extra de cada tipo y los 7 días.
// Los precios nuevos rigen desde hoy y no cambian cobros anteriores.
export async function saveRates(rates) {
  if (useMocks) return mock.saveRates(rates)
  const { data } = await http.put('/api/admin/rates', rates)
  return data
}

// Catálogo de garajes por sucursal (/api/admin/garages).
// [{ id, branchId, code, description, active, roomId, roomNumber }]; roomId es null si está libre.
export async function getGarages(branchId) {
  if (useMocks) return []
  const { data } = await http.get('/api/admin/garages', { params: { branchId } })
  return data
}

// 409 garage_code_taken si el código ya existe en la sucursal
export async function createGarage(garage) {
  const { data } = await http.post('/api/admin/garages', garage)
  return data
}

// { description, active }; 409 garage_in_use al retirar un garaje que usa una habitación activa
export async function updateGarage(id, changes) {
  const { data } = await http.patch(`/api/admin/garages/${id}`, changes)
  return data
}
