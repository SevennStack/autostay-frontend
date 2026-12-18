import http from './http'
import * as mock from './mocks/checkout'
import { getActiveStaysFromBoard } from './rooms'
import { getStayOrders } from './orders'
import { getRoomTypes } from './catalogs'
import { getStayShifts } from './stays'
import { quoteStay } from './pricing'
import { getSettings } from './settings'
import { toLocalIso } from '@/utils/time'

// La salida ya existe en el backend: POST /api/stays/{id}/check-out cobra, cierra la estancia
// y pasa la habitación a limpieza en una transacción. Falta la vista previa del cobro: mientras
// CHECKOUT_PREVIEW_CONNECTED sea false se estima con la cotización real y los pedidos entregados.
// Contrato en docs/contrato-api-salida-cobro.md
export const CHECKOUT_CONNECTED = true
export const CHECKOUT_PREVIEW_CONNECTED = false
const useMocks = !CHECKOUT_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

// Estancias activas de la sucursal (del tablero) con cuántos pedidos siguen en cocina
export async function getActiveStays() {
  if (useMocks) return mock.getActiveStays()
  const stays = await getActiveStaysFromBoard()
  const orders = await Promise.all(stays.map((s) => getStayOrders(s.id, s.roomNumber)))
  return stays.map((s, i) => ({
    ...s,
    pendingOrders: orders[i].filter((o) => o.status === 'PENDING' || o.status === 'PREPARING').length,
  }))
}

async function setting(key) {
  return Number((await getSettings()).find((x) => x.key === key)?.value)
}

/**
 * Desglose a la hora actual, sin registrar nada. Sin endpoint propio se arma con
 * POST /api/pricing/quote (real) y los pedidos entregados sin cobrar; el descuento por visitas
 * y el anticipo los aplica el servidor al cobrar (approximate: true).
 */
export async function getCheckoutPreview(stayId) {
  if (useMocks) return mock.getCheckoutPreview(stayId)
  if (CHECKOUT_PREVIEW_CONNECTED) {
    const { data } = await http.get(`/api/stays/${stayId}/checkout-preview`)
    return data
  }
  const stays = await getActiveStaysFromBoard()
  const stay = stays.find((s) => s.id === Number(stayId))
  if (!stay) {
    const error = new Error('stay_not_active')
    error.response = { status: 409, data: { code: 'stay_not_active' } }
    throw error
  }
  const [types, shifts, orders, graceMinutes, intervalMinutes] = await Promise.all([
    getRoomTypes(),
    getStayShifts(),
    getStayOrders(stay.id, stay.roomNumber),
    setting('pricing_grace_period_minutes'),
    setting('pricing_overtime_interval_minutes'),
  ])
  const now = new Date()
  const shift = shifts.find((x) => x.code === stay.stayShiftCode)
  const quote = await quoteStay({
    roomTypeId: types.find((t) => t.name === stay.roomType)?.id,
    stayShiftId: shift?.id,
    checkIn: toLocalIso(new Date(stay.checkInAt)),
    checkOut: toLocalIso(now),
  })
  const delivered = orders.filter((o) => o.status === 'DELIVERED' && !o.chargeId)
  const consumptionAmount = delivered.reduce((sum, o) => sum + o.total, 0)
  const stayedMinutes = Math.floor((now - new Date(stay.checkInAt)) / 60_000)
  return {
    stayId: stay.id,
    roomNumber: stay.roomNumber,
    roomType: stay.roomType,
    plate: stay.plate,
    anonymousCode: stay.plate ? null : stay.anonymousCode,
    stayShiftCode: stay.stayShiftCode,
    stayShiftName: stay.stayShiftName,
    checkInAt: stay.checkInAt,
    scheduledEndAt: stay.scheduledEndAt,
    calculatedAt: now.toISOString(),
    stayedMinutes,
    graceMinutes,
    intervalMinutes,
    overtimeMinutes: Math.max(0, Math.floor((now - new Date(stay.scheduledEndAt)) / 60_000)),
    overtimeIntervals: quote.overtimeIntervals,
    overtimeHourlyRate: Number(quote.appliedOvertimeHourlyRate),
    shiftPrice: Number(quote.appliedShiftPrice),
    surchargePercentage: 0,
    overtimeCharge: Number(quote.overtimeCharge),
    consumptionAmount,
    consumptionLines: delivered.flatMap((o) =>
      o.items.map((i) => ({ orderId: o.id, name: i.name, quantity: i.quantity, subtotal: i.quantity * i.unitPrice })),
    ),
    pendingOrders: orders.filter((o) => o.status === 'PENDING' || o.status === 'PREPARING').length,
    visitsThisMonth: null,
    discountPercentage: 0,
    discountAmount: 0,
    appliedDeposit: 0,
    total: Number(quote.totalPrice) + consumptionAmount,
    approximate: true,
  }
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
 * Cierra la estancia: el servidor calcula el cobro final, registra el pago completo con un
 * método, cierra la estancia y pasa la habitación a En limpieza. payments: [{ paymentMethodId,
 * receivedAmount }]; solo se admite un método. Devuelve el comprobante para mostrar.
 * Errores: 409 orders_not_ready_for_checkout (RN-05), 404 sin caja abierta, 409 stay_not_active.
 */
export async function checkOut(stayId, payments, preview) {
  if (useMocks) return mock.checkOut(stayId, payments)
  const methods = await getPaymentMethods()
  const method = methods.find((m) => m.id === payments[0].paymentMethodId)
  const { data } = await http.post(`/api/stays/${stayId}/check-out`, { paymentMethodCode: method.code })
  const c = data.charge
  const total = Number(c.total)
  const paid = total - Number(data.balanceDue)
  const received = method.isCash && payments[0].receivedAmount ? Number(payments[0].receivedAmount) : paid
  return {
    ...preview,
    approximate: false,
    chargeId: c.chargeId,
    receiptNumber: c.receiptNumber,
    chargedAt: c.chargedAt,
    calculatedAt: data.checkOutAt,
    shiftPrice: Number(c.shiftPrice),
    overtimeMinutes: c.overtimeMinutes,
    overtimeIntervals: c.overtimeIntervals,
    overtimeCharge: Number(c.overtimeCharge),
    consumptionAmount: Number(c.consumptionAmount),
    visitsThisMonth: c.visitCount,
    discountPercentage: Number(c.discountPercentage),
    discountAmount: Number(c.discountAmount),
    appliedDeposit: Number(c.appliedDeposit),
    total,
    balanceDue: Number(data.balanceDue),
    payments: [
      {
        method: method.name,
        isCash: method.isCash,
        amount: paid,
        receivedAmount: received,
        change: Math.max(0, Math.round((received - paid) * 100) / 100),
        reference: data.paymentReceiptNumber,
      },
    ],
  }
}
