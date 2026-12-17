import { apiError, delay } from './paging'
import { MOCK_RATES, SHIFT_MINUTES, db, orderTotal } from './operation'

// Imita el cálculo que hará el backend (RN-02, RN-05, RN-07) solo para la vista previa.
// En producción el frontend nunca calcula cobros: muestra lo que devuelve la API.
const GRACE_MINUTES = 10
const INTERVAL_MINUTES = 15
const FREQUENT_VISITS = 5
const FREQUENT_DISCOUNT = 10

const PAYMENT_METHODS = [
  { id: 1, code: 'CASH', name: 'Efectivo', isCash: true },
  { id: 2, code: 'CARD', name: 'Tarjeta', isCash: false },
  { id: 3, code: 'TRANSFER', name: 'Transferencia', isCash: false },
]

const round = (value) => Math.round(value * 100) / 100

function findStay(stayId) {
  return db.stays.find((s) => s.id === Number(stayId) && s.status === 'ACTIVE')
}

function buildPreview(stay) {
  const now = new Date()
  const rates = MOCK_RATES[stay.roomType]
  const stayedMinutes = Math.floor((now - new Date(stay.checkInAt)) / 60_000)
  const overtimeMinutes = Math.max(0, stayedMinutes - SHIFT_MINUTES[stay.stayShiftCode])
  const overtimeIntervals = overtimeMinutes > GRACE_MINUTES ? Math.ceil(overtimeMinutes / INTERVAL_MINUTES) : 0
  const overtimeCharge = round((overtimeIntervals * INTERVAL_MINUTES * rates.overtime) / 60)
  const shiftPrice = rates[stay.stayShiftCode]

  const orders = db.orders.filter((o) => o.stayId === stay.id && o.status !== 'CANCELLED')
  const delivered = orders.filter((o) => o.status === 'DELIVERED')
  const consumptionAmount = round(delivered.reduce((sum, o) => sum + orderTotal(o), 0))

  const subtotal = shiftPrice + overtimeCharge + consumptionAmount
  const discountPercentage = stay.visitsThisMonth >= FREQUENT_VISITS ? FREQUENT_DISCOUNT : 0
  const discountAmount = round((subtotal * discountPercentage) / 100)
  const appliedDeposit = Math.min(stay.appliedDeposit, subtotal - discountAmount)

  return {
    stayId: stay.id,
    roomNumber: stay.roomNumber,
    roomType: stay.roomType,
    plate: stay.plate,
    anonymousCode: stay.anonymousCode ?? null,
    stayShiftCode: stay.stayShiftCode,
    stayShiftName: stay.stayShiftName,
    checkInAt: stay.checkInAt,
    scheduledEndAt: stay.scheduledEndAt,
    calculatedAt: now.toISOString(),
    stayedMinutes,
    graceMinutes: GRACE_MINUTES,
    overtimeMinutes,
    overtimeIntervals,
    intervalMinutes: INTERVAL_MINUTES,
    overtimeHourlyRate: rates.overtime,
    shiftPrice,
    surchargePercentage: 0,
    overtimeCharge,
    consumptionAmount,
    consumptionLines: delivered.flatMap((o) =>
      o.items.map((item) => ({
        orderId: o.id,
        name: item.name,
        quantity: item.quantity,
        subtotal: item.quantity * item.unitPrice,
      })),
    ),
    pendingOrders: orders.filter((o) => o.status !== 'DELIVERED').length,
    visitsThisMonth: stay.visitsThisMonth,
    discountPercentage,
    discountAmount,
    appliedDeposit,
    total: round(subtotal - discountAmount - appliedDeposit),
  }
}

export function getActiveStays() {
  return delay(
    db.stays
      .filter((s) => s.status === 'ACTIVE')
      .map((s) => ({
        ...s,
        pendingOrders: db.orders.filter((o) => o.stayId === s.id && ['PENDING', 'PREPARING'].includes(o.status))
          .length,
      })),
  )
}

export function getCheckoutPreview(stayId) {
  const stay = findStay(stayId)
  if (!stay) return apiError(404, 'stay_not_found')
  return delay(buildPreview(stay))
}

export const getPaymentMethods = () => delay(PAYMENT_METHODS)

export function checkOut(stayId, payments) {
  const stay = findStay(stayId)
  if (!stay) return apiError(409, 'stay_not_active')
  if (db.cashShift?.status !== 'OPEN') return apiError(409, 'cash_register_closed')

  const preview = buildPreview(stay)
  if (preview.pendingOrders > 0) return apiError(409, 'orders_pending')

  const paid = round(payments.reduce((sum, p) => sum + Number(p.amount), 0))
  if (paid !== preview.total) return apiError(400, 'payment_total_mismatch')

  const chargedAt = new Date().toISOString()
  const receipt = {
    chargeId: db.nextChargeId++,
    receiptNumber: `C-${String(db.nextReceipt++).padStart(6, '0')}`,
    chargedAt,
    cashierName: db.cashShift.cashierName,
    ...preview,
    payments: payments.map((p, index) => {
      const method = PAYMENT_METHODS.find((m) => m.id === p.paymentMethodId)
      const received = method.isCash ? Number(p.receivedAmount || p.amount) : Number(p.amount)
      return {
        method: method.name,
        isCash: method.isCash,
        amount: Number(p.amount),
        receivedAmount: received,
        change: round(received - Number(p.amount)),
        reference: method.isCash ? null : p.reference || `AUT-${Date.now().toString().slice(-6)}${index}`,
      }
    }),
  }

  stay.status = 'COMPLETED'
  db.orders.filter((o) => o.stayId === stay.id).forEach((o) => (o.chargeId = receipt.chargeId))
  db.charges.push(receipt)
  return delay(receipt)
}
