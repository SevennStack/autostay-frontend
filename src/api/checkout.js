import http from './http'
import * as mock from './mocks/checkout'
import { getCurrentCashShift } from './cash'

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

// CASH, CARD, TRANSFER (payment_method). El backend todavía no los publica; son los mismos
// códigos sembrados, que es lo que pide POST /api/payments/charges/{id}
export const PAYMENT_METHODS_CONNECTED = false

export async function getPaymentMethods() {
  if (useMocks || !PAYMENT_METHODS_CONNECTED) return mock.getPaymentMethods()
  const { data } = await http.get('/api/payment-methods')
  return data
}

/**
 * Cierra la estancia con su cobro, en dos pasos que siguen al backend:
 * 1. POST /api/stays/{id}/check-out emite el cobro (charge) con el total del servidor.
 * 2. Cada pago se registra con POST /api/payments/charges/{chargeId} en la caja abierta
 *    (ese endpoint ya existe). Al quedar saldado, el backend completa la salida y pasa la
 *    habitación a En limpieza.
 * payments: [{ paymentMethodId, amount, receivedAmount, reference }]
 * Errores: 409 orders_pending (RN-05), 409 cash_register_closed, 400 payment exceeds balance.
 */
export async function checkOut(stayId, payments) {
  if (useMocks) return mock.checkOut(stayId, payments)
  const [{ data: charge }, methods, cash] = await Promise.all([
    http.post(`/api/stays/${stayId}/check-out`),
    getPaymentMethods(),
    getCurrentCashShift(),
  ])
  if (!cash) {
    const error = new Error('cash_register_closed')
    error.response = { status: 409, data: { code: 'cash_register_closed' } }
    throw error
  }
  const recorded = []
  for (const p of payments) {
    const method = methods.find((m) => m.id === p.paymentMethodId)
    const { data } = await http.post(`/api/payments/charges/${charge.chargeId}`, {
      amount: p.amount,
      paymentMethodCode: method.code,
      cashRegisterShiftId: cash.id,
    })
    recorded.push({
      method: method.name,
      isCash: method.isCash,
      amount: Number(data.payment.amount),
      receivedAmount: method.isCash && p.receivedAmount ? p.receivedAmount : Number(data.payment.amount),
      change: method.isCash && p.receivedAmount ? Math.max(0, p.receivedAmount - p.amount) : 0,
      reference: method.isCash ? null : data.receipt.paymentReceiptNumber,
    })
  }
  return { ...charge, payments: recorded }
}
