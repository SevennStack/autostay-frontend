import { delay, toPage } from './paging'
import { minutesAgo } from './operation'

// Registros con la forma de audit_log (V15): valores anteriores y nuevos en JSON
const entries = [
  { minutes: 4, user: 'Recepción 1', role: 'Recepcionista', op: 'INSERT', table: 'charge', id: 1042, old: null, new: { receipt_number: 'C-001042', stay_id: 503, shift_price: 120, overtime_charge: 30, consumption_amount: 0, discount_amount: 0, total: 150, status: 'ISSUED' } },
  { minutes: 4, user: 'Recepción 1', role: 'Recepcionista', op: 'INSERT', table: 'payment', id: 2210, old: null, new: { charge_id: 1042, payment_method_id: 1, amount: 150, voided: false } },
  { minutes: 4, user: 'Recepción 1', role: 'Recepcionista', op: 'UPDATE', table: 'stay', id: 503, old: { status: 'ACTIVE', check_out_at: null }, new: { status: 'COMPLETED', check_out_at: '2026-12-17T18:32:05Z' } },
  { minutes: 22, user: 'Recepción 1', role: 'Recepcionista', op: 'INSERT', table: 'customer_order', id: 73, old: null, new: { stay_id: 501, origin: 'ROOM', status: 'PENDING' } },
  { minutes: 35, user: 'Recepción 1', role: 'Recepcionista', op: 'INSERT', table: 'reservation', id: 42, old: null, new: { room_id: 12, estimated_amount: 250, deposit_percentage: 30, deposit_amount: 75, status: 'PENDING' } },
  { minutes: 35, user: 'Recepción 1', role: 'Recepcionista', op: 'INSERT', table: 'payment', id: 2205, old: null, new: { reservation_id: 42, payment_method_id: 2, amount: 75, reference: 'AUT-118204' } },
  { minutes: 130, user: null, role: null, op: 'UPDATE', table: 'reservation', id: 40, old: { status: 'PENDING', deposit_retained: false }, new: { status: 'NO_SHOW', deposit_retained: true } },
  { minutes: 300, user: 'Recepción 1', role: 'Recepcionista', op: 'INSERT', table: 'cash_register_shift', id: 31, old: null, new: { staff_shift_id: 2, opening_amount: 500, status: 'OPEN' } },
  { minutes: 310, user: 'Recepción 2', role: 'Recepcionista', op: 'UPDATE', table: 'cash_register_shift', id: 30, old: { status: 'OPEN', declared_cash: null, expected_cash: null }, new: { status: 'CLOSED', declared_cash: 2185.5, expected_cash: 2185.5, difference: 0 } },
  { minutes: 820, user: 'Recepción 3', role: 'Recepcionista', op: 'UPDATE', table: 'cash_register_shift', id: 29, old: { status: 'OPEN', declared_cash: null }, new: { status: 'CLOSED', declared_cash: 3360, expected_cash: 3410, difference: -50, closing_comment: 'Faltaron Q50; se revisará con el turno siguiente.' } },
  { minutes: 1500, user: 'Ana Gerencia', role: 'Gerente', op: 'INSERT', table: 'cash_register_reopening', id: 6, old: null, new: { cash_register_shift_id: 27, reason: 'Faltaba registrar un cobro con tarjeta.', previous_difference: -120 } },
  { minutes: 1500, user: 'Ana Gerencia', role: 'Gerente', op: 'UPDATE', table: 'cash_register_shift', id: 27, old: { status: 'CLOSED' }, new: { status: 'OPEN', closed_at: null } },
  { minutes: 1620, user: 'Recepción 2', role: 'Recepcionista', op: 'UPDATE', table: 'charge', id: 1003, old: { status: 'ISSUED', void_reason: null }, new: { status: 'VOIDED', void_reason: 'Cobro duplicado por error de captura.' } },
  { minutes: 2880, user: 'Administración', role: 'Administrador', op: 'UPDATE', table: 'rate', id: 9, old: { amount: 430, valid_until: null }, new: { amount: 430, valid_until: '2026-12-15' } },
  { minutes: 2880, user: 'Administración', role: 'Administrador', op: 'INSERT', table: 'rate', id: 21, old: null, new: { room_type_id: 2, stay_shift_id: 3, amount: 450, valid_from: '2026-12-16' } },
].map((e, index) => ({
  id: 9000 - index,
  loggedAt: minutesAgo(e.minutes),
  userName: e.user,
  userRole: e.role,
  operation: e.op,
  tableName: e.table,
  recordId: e.id,
  oldValues: e.old,
  newValues: e.new,
}))

export function getAuditLog({ tableName, operation, from, to, recordId, page = 0, size = 20 } = {}) {
  const list = entries
    .filter((e) => !tableName || e.tableName === tableName)
    .filter((e) => !operation || e.operation === operation)
    .filter((e) => !recordId || e.recordId === Number(recordId))
    .filter((e) => !from || e.loggedAt.slice(0, 10) >= from)
    .filter((e) => !to || e.loggedAt.slice(0, 10) <= to)
  return delay(toPage(list, { page, size }))
}
