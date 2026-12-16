import http from './http'

/**
 * Vista previa del precio de una estancia. No registra ningún cobro.
 * checkIn y checkOut van en hora local del negocio, sin zona: "2026-12-16T21:30:00".
 * Responde { appliedShiftPrice, appliedOvertimeHourlyRate, overtimeIntervals,
 *            overtimeCharge, totalPrice, surchargeApplied }.
 */
export async function quoteStay({ roomTypeId, stayShiftId, checkIn, checkOut }) {
  const { data } = await http.post('/api/pricing/quote', { roomTypeId, stayShiftId, checkIn, checkOut })
  return data
}
