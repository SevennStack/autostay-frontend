import http, { cleanParams, errorCode } from './http'
import * as mock from './mocks/cash'

// La caja ya existe en el backend (/api/cash-registers). Faltan el catálogo de turnos del
// personal y el resumen de cobros por método: mientras no existan, el catálogo es el mismo
// que se siembra en staff_shift y el resumen no se muestra. Contrato en docs/contrato-api-caja.md
export const CASH_CONNECTED = true
export const STAFF_SHIFTS_CONNECTED = false
export const CASH_SUMMARY_CONNECTED = false
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

const SHIFT_LABELS = { MORNING: 'Mañana', AFTERNOON: 'Tarde', NIGHT: 'Noche' }

// Adapta la respuesta del backend a lo que muestran las pantallas
function toShift(register) {
  if (!register) return null
  return {
    ...register,
    staffShift: register.staffShift ?? SHIFT_LABELS[register.staffShiftName] ?? register.staffShiftName,
    cashierName: register.cashierName ?? `Usuario ${register.userId}`,
    reopenings: register.reopenings ?? [],
  }
}

// Turnos del personal: mañana, tarde y noche (staff_shift)
export async function getStaffShifts() {
  if (useMocks || !STAFF_SHIFTS_CONNECTED) return mock.getStaffShifts()
  const { data } = await http.get('/api/staff-shifts')
  return data
}

// Caja abierta del usuario autenticado, o null si no tiene
export async function getCurrentCashShift() {
  if (useMocks) return mock.getCurrentCashShift()
  try {
    const { data } = await http.get('/api/cash-registers/current')
    return toShift(data)
  } catch (error) {
    if (errorCode(error) === 'cash_register_not_found') return null
    throw error
  }
}

// 409 cash_register_already_open si ya tiene una abierta en ese turno
export async function openCashShift({ staffShiftId, openingAmount }) {
  if (useMocks) return mock.openCashShift({ staffShiftId, openingAmount })
  const { data } = await http.post('/api/cash-registers', { staffShiftId, openingAmount })
  return toShift(data)
}

/**
 * Caja con sus totales. Mientras no exista el resumen, se lee la caja sola: sin cobros por
 * método y sin efectivo esperado, que el servidor calcula al cerrar.
 */
export async function getCashShiftSummary(id) {
  if (useMocks) return mock.getCashShiftSummary(id)
  const { data } = await http.get(`/api/cash-registers/${id}${CASH_SUMMARY_CONNECTED ? '/summary' : ''}`)
  return toShift(data)
}

/**
 * Cierra la caja con el efectivo contado. El servidor calcula esperado y diferencia (RN-06).
 * 400 closing_comment_required_for_difference si hay diferencia y no se explica.
 */
export async function closeCashShift(id, { declaredCash, comment }) {
  if (useMocks) return mock.closeCashShift(id, { declaredCash, comment })
  const { data } = await http.post(`/api/cash-registers/${id}/close`, { declaredCash, closingComment: comment })
  return toShift(data)
}

// Gerencia ve las cajas de su sucursal; recepción solo las suyas. { status, page, size }
export async function getCashShifts(params = {}) {
  if (useMocks) return mock.getCashShifts(params)
  const { data } = await http.get('/api/cash-registers', {
    params: cleanParams({ ...params, sort: 'openedAt', direction: 'DESC' }),
  })
  return { ...data, content: data.content.map(toShift) }
}

// Solo el gerente puede reabrir una caja cerrada (RN-06)
export async function reopenCashShift(id, reason) {
  if (useMocks) return mock.reopenCashShift(id, reason)
  const { data } = await http.post(`/api/cash-registers/${id}/reopen`, { reason })
  return toShift(data)
}
