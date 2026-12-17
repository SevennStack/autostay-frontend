import http from './http'
import * as mock from './mocks/checkout'

// El backend todavía no publica la salida ni el cobro (HU-02-02 y HU-04-02).
// Mientras CHECKOUT_CONNECTED sea false se usan datos simulados.
// Contrato propuesto en docs/contrato-api-salida-cobro.md
export const CHECKOUT_CONNECTED = false
const useMocks = !CHECKOUT_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

// Estancias activas de la sucursal de la recepcionista, con la placa ya enmascarada
export async function getActiveStays() {
  if (useMocks) return mock.getActiveStays()
  const { data } = await http.get('/api/stays', { params: { status: 'ACTIVE', size: 100 } })
  return data.content
}

/**
 * Desglose calculado por el servidor a la hora actual: turno, tiempo extra,
 * consumos, descuento y anticipo. No registra nada.
 */
export async function getCheckoutPreview(stayId) {
  if (useMocks) return mock.getCheckoutPreview(stayId)
  const { data } = await http.get(`/api/stays/${stayId}/checkout-preview`)
  return data
}

// CASH, CARD, TRANSFER
export async function getPaymentMethods() {
  if (useMocks) return mock.getPaymentMethods()
  const { data } = await http.get('/api/payment-methods')
  return data
}

/**
 * Cierra la estancia con su cobro. payments: [{ paymentMethodId, amount, receivedAmount, reference }].
 * Devuelve el comprobante simulado. La habitación pasa a En limpieza.
 * Errores: 409 orders_pending (RN-05), 409 cash_register_closed, 400 payment_total_mismatch.
 */
export async function checkOut(stayId, payments) {
  if (useMocks) return mock.checkOut(stayId, payments)
  const { data } = await http.post(`/api/stays/${stayId}/check-out`, { payments })
  return data
}
