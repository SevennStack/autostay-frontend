import http, { cleanParams } from './http'
import * as mock from './mocks/reservations'
import { getCurrentCashShift } from './cash'
import { getPaymentMethods } from './checkout'
import { getStayShifts } from './stays'
import { getRoomTypes } from './catalogs'
import { getAllBoardRooms } from './rooms'
import { quoteStay } from './pricing'
import { getSettings } from './settings'
import { expectedCheckOut, toLocalIso } from '@/utils/time'

// Las reservas ya existen en el backend (/api/reservations). Falta la vista previa del
// anticipo: mientras RESERVATION_QUOTE_CONNECTED sea false se estima con la cotización real
// del turno y el porcentaje configurado, y el servidor confirma el monto al reservar.
// Contrato en docs/contrato-api-reservas.md
export const RESERVATIONS_CONNECTED = true
export const RESERVATION_QUOTE_CONNECTED = true
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

const MIN = 60_000

async function setting(key) {
  return Number((await getSettings()).find((s) => s.key === key)?.value)
}

// La respuesta no trae nombre del turno: se completa para la pantalla. El vencimiento (expiresAt) ya lo calcula
// el servidor; la tolerancia solo se lee si falta, porque /api/admin/settings es exclusivo del Administrador.
async function decorate(list) {
  const needsGrace = list.some((r) => !r.expiresAt)
  const [shifts, noShowMinutes] = await Promise.all([
    getStayShifts(),
    needsGrace ? setting('reservation_no_show_grace_period_minutes').catch(() => null) : null,
  ])
  return list.map((r) => ({
    ...r,
    stayShiftName: r.stayShiftName ?? shifts.find((s) => s.id === r.stayShiftId)?.name ?? r.stayShiftCode,
    roomType: r.roomType ?? '',
    plate: r.plate ?? null,
    anonymousCode: r.anonymousCode ?? (r.plate ? null : `Cliente ${r.customerId}`),
    expiresAt: r.expiresAt ?? (noShowMinutes == null ? null
      : new Date(new Date(r.expectedArrivalAt).getTime() + noShowMinutes * MIN).toISOString()),
  }))
}

// Reservas de la sucursal. status: PENDING, FULFILLED, NO_SHOW, CANCELLED, VOIDED
export async function getReservations(params = {}) {
  if (useMocks) return mock.getReservations(params)
  const { data } = await http.get('/api/reservations', { params: cleanParams(params) })
  return { ...data, content: await decorate(data.content) }
}

/**
 * Monto estimado y anticipo antes de reservar: { estimatedAmount, depositPercentage, depositAmount, expiresAt }.
 * Mientras no exista /api/reservations/quote se calcula con POST /api/pricing/quote (real) y el
 * porcentaje configurado; es solo una referencia, el anticipo oficial lo fija el servidor al crear.
 */
export async function quoteReservation({ roomId, stayShiftId, expectedArrivalAt }) {
  if (useMocks) return mock.quoteReservation({ roomId, stayShiftId, expectedArrivalAt })
  if (RESERVATION_QUOTE_CONNECTED) {
    const { data } = await http.post('/api/reservations/quote', { roomId, stayShiftId, expectedArrivalAt })
    return data
  }
  const [rooms, types, shifts, percentage, noShowMinutes] = await Promise.all([
    getAllBoardRooms(),
    getRoomTypes(),
    getStayShifts(),
    setting('reservation_deposit_percentage'),
    setting('reservation_no_show_grace_period_minutes'),
  ])
  const room = rooms.find((r) => r.id === roomId)
  const shift = shifts.find((s) => s.id === stayShiftId)
  const arrival = new Date(expectedArrivalAt)
  const quote = await quoteStay({
    roomTypeId: types.find((t) => t.name === room?.roomType)?.id,
    stayShiftId,
    checkIn: toLocalIso(arrival),
    checkOut: toLocalIso(expectedCheckOut(shift, arrival)),
  })
  const estimatedAmount = Number(quote.appliedShiftPrice)
  return {
    estimatedAmount,
    depositPercentage: percentage,
    depositAmount: Math.round(estimatedAmount * percentage) / 100,
    expiresAt: new Date(arrival.getTime() + noShowMinutes * MIN).toISOString(),
    approximate: true,
  }
}

async function cashAndMethod(paymentMethodId) {
  const [cash, methods] = await Promise.all([getCurrentCashShift(), getPaymentMethods()])
  if (!cash) {
    const error = new Error('cash_register_closed')
    error.response = { status: 409, data: { code: 'cash_register_closed' } }
    throw error
  }
  return { cash, method: methods.find((m) => m.id === paymentMethodId) }
}

/**
 * Crea la reserva y cobra el anticipo completo en la caja abierta. La habitación pasa a Reservada.
 * { roomId, stayShiftId, licensePlate, anonymousCode, expectedArrivalAt, payment: { paymentMethodId } }
 */
export async function createReservation({ payment, ...reservation }) {
  if (useMocks) return mock.createReservation(reservation)
  const { cash, method } = await cashAndMethod(payment.paymentMethodId)
  const { data } = await http.post('/api/reservations', {
    ...reservation,
    paymentMethodCode: method.code,
    cashRegisterShiftId: cash.id,
  })
  return (await decorate([data]))[0]
}

// El cliente llegó: se crea la estancia ligada a la reserva y la habitación pasa a Ocupada
export async function checkInReservation(id) {
  if (useMocks) return mock.checkInReservation(id)
  const { data } = await http.post(`/api/reservations/${id}/check-in`)
  return { reservationId: data.reservation.id, roomNumber: data.reservation.roomNumber, scheduledEndAt: data.stay.scheduledEndAt }
}

/**
 * Cancela una reserva pendiente. El anticipo se retiene salvo que refund venga con el método
 * de devolución: { refundDeposit: true, paymentMethodId }. La devolución es un movimiento aparte.
 */
export async function cancelReservation(id, refund = null) {
  if (useMocks) return mock.cancelReservation(id)
  let body = { refundDeposit: false }
  if (refund?.refundDeposit) {
    const { cash, method } = await cashAndMethod(refund.paymentMethodId)
    body = { refundDeposit: true, paymentMethodCode: method.code, cashRegisterShiftId: cash.id }
  }
  const { data } = await http.post(`/api/reservations/${id}/cancel`, body)
  return { ...data.reservation, refundedAmount: data.refundedAmount }
}
