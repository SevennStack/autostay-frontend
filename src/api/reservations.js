import http, { cleanParams } from './http'
import * as mock from './mocks/reservations'

// El backend todavía no publica las reservas (HU-05-01). Mientras RESERVATIONS_CONNECTED
// sea false se usan datos simulados. Contrato propuesto en docs/contrato-api-reservas.md
export const RESERVATIONS_CONNECTED = false
const useMocks = !RESERVATIONS_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

// Reservas de la sucursal. status: PENDING, FULFILLED, NO_SHOW, CANCELLED
export async function getReservations(params = {}) {
  if (useMocks) return mock.getReservations(params)
  const { data } = await http.get('/api/reservations', { params: cleanParams(params) })
  return data
}

/**
 * Monto estimado y anticipo que exige el servidor (RN-04) para una habitación, turno y hora.
 * { estimatedAmount, depositPercentage, depositAmount, expiresAt }
 */
export async function quoteReservation({ roomId, stayShiftId, expectedArrivalAt }) {
  if (useMocks) return mock.quoteReservation({ roomId, stayShiftId, expectedArrivalAt })
  const { data } = await http.post('/api/reservations/quote', { roomId, stayShiftId, expectedArrivalAt })
  return data
}

/**
 * Crea la reserva y cobra el anticipo en la caja abierta. La habitación pasa a Reservada.
 * { roomId, stayShiftId, licensePlate, anonymousCode, expectedArrivalAt, payment: { paymentMethodId, reference } }
 */
export async function createReservation(reservation) {
  if (useMocks) return mock.createReservation(reservation)
  const { data } = await http.post('/api/reservations', reservation)
  return data
}

// El cliente llegó: se crea la estancia con el anticipo aplicado y la habitación pasa a Ocupada
export async function checkInReservation(id) {
  if (useMocks) return mock.checkInReservation(id)
  const { data } = await http.post(`/api/reservations/${id}/check-in`)
  return data
}

export async function cancelReservation(id, reason) {
  if (useMocks) return mock.cancelReservation(id, reason)
  const { data } = await http.post(`/api/reservations/${id}/cancel`, { reason })
  return data
}
