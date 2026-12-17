import { apiError, delay, toPage } from './paging'
import { MOCK_RATES, SHIFT_MINUTES, SHIFT_NAMES, db } from './operation'
import { getAllBoardRooms } from '../rooms'

// Reglas de RN-04 que aplicará el backend; aquí solo alimentan la vista previa
const DEPOSIT_PERCENTAGE = 30
const NO_SHOW_MINUTES = 20
const MIN = 60_000
const SHIFT_CODES = { 1: '3H', 2: '6H', 3: '12H', 4: 'NIGHT' }

const at = (minutesFromNow) => new Date(Date.now() + minutesFromNow * MIN).toISOString()
const round = (value) => Math.round(value * 100) / 100

function reservation(id, roomNumber, roomType, customer, shiftCode, arrivalInMinutes, status, extra = {}) {
  const estimatedAmount = MOCK_RATES[roomType]?.[shiftCode] ?? 0
  const expectedArrivalAt = at(arrivalInMinutes)
  return {
    id,
    roomId: 100 + id,
    roomNumber,
    roomType,
    plate: customer.startsWith('P') || customer.startsWith('M') ? customer : null,
    anonymousCode: customer.startsWith('P') || customer.startsWith('M') ? null : customer,
    stayShiftCode: shiftCode,
    stayShiftName: SHIFT_NAMES[shiftCode],
    createdAt: at(arrivalInMinutes - 180),
    expectedArrivalAt,
    expiresAt: new Date(new Date(expectedArrivalAt).getTime() + NO_SHOW_MINUTES * MIN).toISOString(),
    estimatedAmount,
    depositPercentage: DEPOSIT_PERCENTAGE,
    depositAmount: round((estimatedAmount * DEPOSIT_PERCENTAGE) / 100),
    status,
    depositRetained: status === 'NO_SHOW',
    ...extra,
  }
}

const reservations = [
  reservation(41, '106', 'Jacuzzi', 'P-***771', '6H', 45, 'PENDING'),
  // llegó la hora pactada: quedan minutos antes de que venza la tolerancia
  reservation(42, '202', 'Suite', 'Q4ZM-81TD', '3H', -14, 'PENDING'),
  reservation(40, '105', 'Estándar', 'M-***302', '3H', -130, 'NO_SHOW'),
  reservation(39, '109', 'Jacuzzi', 'P-***118', '12H', -260, 'FULFILLED'),
  reservation(38, '205', 'Suite', 'P-***640', 'NIGHT', -600, 'CANCELLED', { cancelReason: 'El cliente avisó que no vendría.' }),
]
let nextId = 43

async function findRoom(roomId) {
  const rooms = await getAllBoardRooms()
  return rooms.find((r) => r.id === Number(roomId))
}

export function getReservations({ status, page = 0, size = 20 } = {}) {
  // la inasistencia la resuelve el servidor: pasados 20 min se marca NO_SHOW y se retiene el anticipo
  for (const r of reservations) {
    if (r.status === 'PENDING' && new Date(r.expiresAt) < new Date()) {
      r.status = 'NO_SHOW'
      r.depositRetained = true
    }
  }
  const list = reservations
    .filter((r) => !status || r.status === status)
    .sort((a, b) => b.expectedArrivalAt.localeCompare(a.expectedArrivalAt))
  return delay(toPage(list, { page, size }))
}

export async function quoteReservation({ roomId, stayShiftId, expectedArrivalAt }) {
  const room = await findRoom(roomId)
  if (!room) return apiError(404, 'room_not_found')
  if (new Date(expectedArrivalAt) <= new Date()) return apiError(400, 'arrival_in_past')
  const estimatedAmount = MOCK_RATES[room.roomType]?.[SHIFT_CODES[stayShiftId]] ?? 0
  return delay({
    estimatedAmount,
    depositPercentage: DEPOSIT_PERCENTAGE,
    depositAmount: round((estimatedAmount * DEPOSIT_PERCENTAGE) / 100),
    expiresAt: new Date(new Date(expectedArrivalAt).getTime() + NO_SHOW_MINUTES * MIN).toISOString(),
  })
}

export async function createReservation({ roomId, stayShiftId, licensePlate, anonymousCode, expectedArrivalAt }) {
  const room = await findRoom(roomId)
  if (!room) return apiError(404, 'room_not_found')
  if (room.status !== 'AVAILABLE') return apiError(409, 'room_not_available')
  if (db.cashShift?.status !== 'OPEN') return apiError(409, 'cash_register_closed')
  if (reservations.some((r) => r.roomId === room.id && r.status === 'PENDING')) {
    return apiError(409, 'room_already_reserved')
  }
  const shiftCode = SHIFT_CODES[stayShiftId]
  const created = {
    ...reservation(nextId++, room.number, room.roomType, licensePlate || anonymousCode, shiftCode, 0, 'PENDING'),
    roomId: room.id,
    plate: licensePlate ? `${licensePlate[0]}-***${licensePlate.slice(-3)}` : null,
    anonymousCode: licensePlate ? null : anonymousCode,
    createdAt: new Date().toISOString(),
    expectedArrivalAt,
    expiresAt: new Date(new Date(expectedArrivalAt).getTime() + NO_SHOW_MINUTES * MIN).toISOString(),
  }
  reservations.push(created)
  return delay(created)
}

export function checkInReservation(id) {
  const r = reservations.find((item) => item.id === Number(id))
  if (!r) return apiError(404, 'reservation_not_found')
  if (r.status !== 'PENDING') return apiError(409, 'reservation_not_pending')
  r.status = 'FULFILLED'
  const checkInAt = new Date()
  const stay = {
    id: 600 + r.id,
    roomId: r.roomId,
    roomNumber: r.roomNumber,
    roomType: r.roomType,
    plate: r.plate,
    anonymousCode: r.anonymousCode,
    stayShiftCode: r.stayShiftCode,
    stayShiftName: r.stayShiftName,
    checkInAt: checkInAt.toISOString(),
    scheduledEndAt: new Date(checkInAt.getTime() + SHIFT_MINUTES[r.stayShiftCode] * MIN).toISOString(),
    visitsThisMonth: 1,
    appliedDeposit: r.depositAmount,
    status: 'ACTIVE',
  }
  db.stays.push(stay)
  return delay({ reservationId: r.id, stayId: stay.id, roomNumber: r.roomNumber, scheduledEndAt: stay.scheduledEndAt })
}

export function cancelReservation(id, reason) {
  const r = reservations.find((item) => item.id === Number(id))
  if (!r) return apiError(404, 'reservation_not_found')
  if (r.status !== 'PENDING') return apiError(409, 'reservation_not_pending')
  r.status = 'CANCELLED'
  r.cancelReason = reason
  return delay(r)
}
