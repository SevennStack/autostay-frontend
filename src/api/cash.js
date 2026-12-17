import http, { cleanParams } from './http'
import * as mock from './mocks/cash'

// El backend todavía no publica la caja (HU-04-03). Mientras CASH_CONNECTED sea false
// se usan datos simulados. Contrato propuesto en docs/contrato-api-caja.md
export const CASH_CONNECTED = false
const useMocks = !CASH_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

// Turnos del personal: mañana, tarde y noche (staff_shift)
export async function getStaffShifts() {
  if (useMocks) return mock.getStaffShifts()
  const { data } = await http.get('/api/staff-shifts')
  return data
}

// Caja abierta del usuario autenticado, o null si no tiene
export async function getCurrentCashShift() {
  if (useMocks) return mock.getCurrentCashShift()
  const { data, status } = await http.get('/api/cash-register/current')
  return status === 204 ? null : data
}

// 409 cash_register_already_open si ya tiene una abierta
export async function openCashShift({ staffShiftId, openingAmount }) {
  if (useMocks) return mock.openCashShift({ staffShiftId, openingAmount })
  const { data } = await http.post('/api/cash-register', { staffShiftId, openingAmount })
  return data
}

// Fondo inicial, cobros por método y efectivo esperado, calculados por el servidor
export async function getCashShiftSummary(id) {
  if (useMocks) return mock.getCashShiftSummary(id)
  const { data } = await http.get(`/api/cash-register/${id}/summary`)
  return data
}

/**
 * Cierra la caja con el efectivo contado. El servidor calcula esperado y diferencia (RN-06).
 * 400 closing_comment_required si hay diferencia y no se explica.
 */
export async function closeCashShift(id, { declaredCash, comment }) {
  if (useMocks) return mock.closeCashShift(id, { declaredCash, comment })
  const { data } = await http.post(`/api/cash-register/${id}/close`, { declaredCash, comment })
  return data
}

// Gerencia: cajas de la sucursal con filtros de estado y fechas
export async function getCashShifts(params = {}) {
  if (useMocks) return mock.getCashShifts(params)
  const { data } = await http.get('/api/cash-register', { params: cleanParams(params) })
  return data
}

// Solo el gerente puede reabrir una caja cerrada (RN-06)
export async function reopenCashShift(id, reason) {
  if (useMocks) return mock.reopenCashShift(id, reason)
  const { data } = await http.post(`/api/cash-register/${id}/reopen`, { reason })
  return data
}
