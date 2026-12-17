import { apiError, delay, toPage } from './paging'
import { db, minutesAgo } from './operation'

// Cobros anteriores a la sesión de pruebas, con la forma del comprobante de salida
function charge(id, minutes, room, roomType, plate, shift, price, overtime, consumption, payments, extra = {}) {
  const total = price + overtime + consumption
  return {
    chargeId: id,
    receiptNumber: `C-${String(1000 + id).padStart(6, '0')}`,
    chargedAt: minutesAgo(minutes),
    cashierName: 'Recepción 1',
    cashOpen: true,
    roomNumber: room,
    roomType,
    plate,
    anonymousCode: null,
    stayShiftName: shift,
    checkInAt: minutesAgo(minutes + 200),
    calculatedAt: minutesAgo(minutes),
    shiftPrice: price,
    surchargePercentage: 0,
    overtimeMinutes: overtime ? 25 : 0,
    overtimeIntervals: overtime ? 2 : 0,
    intervalMinutes: 15,
    graceMinutes: 10,
    overtimeHourlyRate: 40,
    overtimeCharge: overtime,
    consumptionAmount: consumption,
    consumptionLines: consumption ? [{ orderId: 60 + id, name: 'Cerveza nacional', quantity: consumption / 20, subtotal: consumption }] : [],
    visitsThisMonth: 1,
    discountPercentage: 0,
    discountAmount: 0,
    appliedDeposit: 0,
    total,
    status: 'ISSUED',
    payments: payments.map(([paymentId, method, amount, voided = false]) => ({
      paymentId,
      method,
      isCash: method === 'Efectivo',
      amount,
      receivedAmount: amount,
      change: 0,
      reference: method === 'Efectivo' ? null : `AUT-${400000 + paymentId}`,
      voided,
      paidAt: minutesAgo(minutes),
    })),
    ...extra,
  }
}

const seeded = [
  charge(41, 35, '105', 'Estándar', 'P-***221', '3 horas', 120, 20, 40, [[301, 'Efectivo', 180]]),
  charge(40, 95, '202', 'Suite', 'M-***903', '6 horas', 400, 0, 0, [[299, 'Tarjeta', 250], [300, 'Efectivo', 150]]),
  charge(39, 160, '109', 'Jacuzzi', 'P-***118', '3 horas', 180, 0, 0, [[297, 'Efectivo', 180, true], [298, 'Transferencia', 180]]),
  charge(31, 1500, '104', 'Estándar', 'C-***002', '12 horas', 300, 0, 0, [[250, 'Efectivo', 300]], { cashOpen: false }),
]

let nextPaymentId = 500

// Los cobros hechos en Salida durante la sesión también aparecen aquí
function all() {
  const session = db.charges.map((c) => ({
    ...c,
    status: c.status ?? 'ISSUED',
    cashOpen: db.cashShift?.status === 'OPEN',
    payments: c.payments.map((p) => ({ ...p, paymentId: p.paymentId ?? (p.paymentId = nextPaymentId++), voided: p.voided ?? false, paidAt: c.chargedAt })),
  }))
  return [...session, ...seeded]
}

function withBalance(c) {
  const paid = c.payments.filter((p) => !p.voided).reduce((sum, p) => sum + p.amount, 0)
  return { ...c, balanceDue: Math.max(0, Math.round((c.total - paid) * 100) / 100) }
}

export function getCharges({ status, page = 0, size = 20 } = {}) {
  const list = all()
    .filter((c) => !status || c.status === status)
    .map(withBalance)
    .sort((a, b) => b.chargedAt.localeCompare(a.chargedAt))
  return delay(toPage(list, { page, size }))
}

export function getCharge(id) {
  const found = all().find((c) => c.chargeId === Number(id))
  return found ? delay(withBalance(found)) : apiError(404, 'charge_not_found')
}

export function voidPayment(paymentId) {
  for (const c of [...db.charges, ...seeded]) {
    const p = c.payments.find((item) => item.paymentId === Number(paymentId))
    if (!p) continue
    if (p.voided) return apiError(409, 'payment_already_voided')
    if (c.cashOpen === false) return apiError(409, 'cash_register_not_open')
    p.voided = true
    return delay({ payment: { ...p }, balanceDue: withBalance(c).balanceDue })
  }
  return apiError(404, 'payment_not_found')
}
