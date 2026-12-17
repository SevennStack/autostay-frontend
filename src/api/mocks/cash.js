import { apiError, delay, toPage } from './paging'
import { db, minutesAgo } from './operation'

const STAFF_SHIFTS = [
  { id: 1, name: 'Mañana', startTime: '06:00:00', endTime: '14:00:00' },
  { id: 2, name: 'Tarde', startTime: '14:00:00', endTime: '22:00:00' },
  { id: 3, name: 'Noche', startTime: '22:00:00', endTime: '06:00:00' },
]

// Cobros que ya tenía la caja abierta antes de esta sesión de pruebas
const SEEDED = [
  { method: 'Efectivo', isCash: true, count: 9, amount: 1240 },
  { method: 'Tarjeta', isCash: false, count: 5, amount: 860 },
  { method: 'Transferencia', isCash: false, count: 2, amount: 300 },
]

const round = (value) => Math.round(value * 100) / 100

function closed(id, cashier, shift, hoursAgo, opening, expected, declared, comment, extra = {}) {
  return {
    id,
    branchId: 1,
    cashierName: cashier,
    staffShift: shift,
    openedAt: minutesAgo(hoursAgo * 60),
    openingAmount: opening,
    status: 'CLOSED',
    closedAt: minutesAgo(hoursAgo * 60 - 480),
    closedBy: cashier,
    expectedCash: expected,
    declaredCash: declared,
    difference: round(declared - expected),
    closingComment: comment,
    reopenings: [],
    ...extra,
  }
}

const history = [
  closed(30, 'Recepción 2', 'Mañana', 13, 500, 2185.5, 2185.5, null),
  closed(29, 'Recepción 3', 'Noche', 21, 500, 3410, 3360, 'Faltaron Q50; se revisará con el turno siguiente.'),
  closed(28, 'Recepción 1', 'Tarde', 29, 500, 2760, 2770, 'Sobraron Q10 de un cambio mal dado.'),
  closed(27, 'Recepción 2', 'Mañana', 37, 500, 1980, 1980, null, {
    reopenings: [{ managerName: 'Gerencia', reopenedAt: minutesAgo(36 * 60), reason: 'Faltaba registrar un cobro con tarjeta.', previousDifference: -120 }],
  }),
]

function current() {
  return db.cashShift && db.cashShift.status === 'OPEN' ? db.cashShift : null
}

function allShifts() {
  return db.cashShift ? [{ reopenings: [], ...db.cashShift }, ...history.filter((h) => h.id !== db.cashShift.id)] : history
}

function summaryOf(shift) {
  const byMethod = new Map(SEEDED.map((m) => [m.method, { ...m }]))
  if (shift.id === db.cashShift?.id) {
    for (const charge of db.charges) {
      for (const p of charge.payments) {
        const entry = byMethod.get(p.method) ?? { method: p.method, isCash: p.isCash, count: 0, amount: 0 }
        entry.count += 1
        entry.amount = round(entry.amount + p.amount)
        byMethod.set(p.method, entry)
      }
    }
  }
  const methods = [...byMethod.values()]
  const cashIn = methods.filter((m) => m.isCash).reduce((sum, m) => sum + m.amount, 0)
  return {
    ...shift,
    methods,
    chargesCount: methods.reduce((sum, m) => sum + m.count, 0),
    totalCharged: round(methods.reduce((sum, m) => sum + m.amount, 0)),
    expectedCash: round(shift.openingAmount + cashIn),
  }
}

export const getStaffShifts = () => delay(STAFF_SHIFTS)

export const getCurrentCashShift = () => delay(current())

export function openCashShift({ staffShiftId, openingAmount }) {
  if (current()) return apiError(409, 'cash_register_already_open')
  if (!(openingAmount >= 0)) return apiError(400, 'invalid_request')
  db.cashShift = {
    id: 32 + history.length,
    branchId: 1,
    cashierName: 'Recepción 1',
    staffShift: STAFF_SHIFTS.find((s) => s.id === staffShiftId)?.name,
    openedAt: new Date().toISOString(),
    openingAmount,
    status: 'OPEN',
  }
  db.charges = []
  SEEDED.forEach((m) => {
    m.count = 0
    m.amount = 0
  })
  return delay(db.cashShift)
}

export function getCashShiftSummary(id) {
  const shift = allShifts().find((s) => s.id === Number(id))
  if (!shift) return apiError(404, 'cash_register_not_found')
  return delay(summaryOf(shift))
}

export function closeCashShift(id, { declaredCash, comment }) {
  const shift = allShifts().find((s) => s.id === Number(id))
  if (!shift || shift.status !== 'OPEN') return apiError(409, 'cash_register_not_open')
  const { expectedCash } = summaryOf(shift)
  const difference = round(declaredCash - expectedCash)
  if (difference !== 0 && !comment?.trim()) return apiError(400, 'closing_comment_required')
  const result = {
    ...shift,
    status: 'CLOSED',
    closedAt: new Date().toISOString(),
    closedBy: shift.cashierName,
    expectedCash,
    declaredCash,
    difference,
    closingComment: comment?.trim() || null,
    reopenings: shift.reopenings ?? [],
  }
  if (shift.id === db.cashShift?.id) db.cashShift = result
  else Object.assign(shift, result)
  return delay(result)
}

export function getCashShifts({ status, page = 0, size = 20 } = {}) {
  const list = allShifts()
    .filter((s) => !status || s.status === status)
    .sort((a, b) => b.openedAt.localeCompare(a.openedAt))
  return delay(toPage(list, { page, size }))
}

export function reopenCashShift(id, reason) {
  const shift = allShifts().find((s) => s.id === Number(id))
  if (!shift) return apiError(404, 'cash_register_not_found')
  if (shift.status !== 'CLOSED') return apiError(409, 'cash_register_not_closed')
  if (!reason?.trim()) return apiError(400, 'reopen_reason_required')
  const reopened = {
    ...shift,
    status: 'OPEN',
    closedAt: null,
    reopenings: [
      ...(shift.reopenings ?? []),
      { managerName: 'Gerencia', reopenedAt: new Date().toISOString(), reason: reason.trim(), previousDifference: shift.difference },
    ],
  }
  if (shift.id === db.cashShift?.id) db.cashShift = reopened
  else Object.assign(shift, reopened)
  return delay(reopened)
}
