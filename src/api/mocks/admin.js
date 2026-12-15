import { apiError, delay, toPage } from './paging'

// Datos ficticios en memoria con la misma forma que la API de administración.
// Se pierden al recargar la página.

const branches = [
  { id: 1, name: 'Sucursal Central' },
  { id: 2, name: 'Sucursal Norte' },
  { id: 3, name: 'Sucursal Sur' },
]

const roomTypes = [
  { id: 1, name: 'Estándar', description: 'Cama matrimonial y garaje privado' },
  { id: 2, name: 'Jacuzzi', description: 'Estándar más jacuzzi' },
  { id: 3, name: 'Suite', description: 'Jacuzzi más sala y pasaplatos ampliado' },
]

const stayShifts = [
  { id: 1, code: '3H', name: '3 horas' },
  { id: 2, code: '6H', name: '6 horas' },
  { id: 3, code: '12H', name: '12 horas' },
  { id: 4, code: 'NIGHT', name: 'Noche' },
]

// 10 habitaciones por sucursal: 4 estándar, 3 jacuzzi, 3 suites
let nextId = 1
const rooms = branches.flatMap((branch) =>
  Array.from({ length: 10 }, (_, i) => {
    const typeId = i < 4 ? 1 : i < 7 ? 2 : 3
    const number = `${branch.id}${String(i + 1).padStart(2, '0')}`
    return {
      id: nextId++,
      branchId: branch.id,
      number,
      garageNumber: `G${number}`,
      roomTypeId: typeId,
      status: 'AVAILABLE',
      statusSince: new Date().toISOString(),
      maintenanceNote: null,
      active: true,
    }
  }),
)
rooms[2].status = 'OCCUPIED'
rooms[5].status = 'CLEANING'
rooms[7].status = 'MAINTENANCE'
rooms[7].maintenanceNote = 'Jacuzzi sin presión'

const today = new Date().toISOString().slice(0, 10)
const BASE = { 1: [120, 200, 300, 350], 2: [180, 300, 450, 500], 3: [250, 400, 600, 700] }
let rates = Object.entries(BASE).flatMap(([typeId, amounts]) =>
  amounts.map((amount, i) => ({ roomTypeId: Number(typeId), stayShiftId: i + 1, amount, validFrom: today })),
)
let overtime = [
  { roomTypeId: 1, hourlyAmount: 40, validFrom: today },
  { roomTypeId: 2, hourlyAmount: 60, validFrom: today },
  { roomTypeId: 3, hourlyAmount: 80, validFrom: today },
]
const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
let surchargeDays = DAYS.map((name, i) => ({ isoDay: i + 1, name, percentage: i >= 4 ? 20 : 0 }))

function withType(room) {
  return { ...room, roomType: roomTypes.find((t) => t.id === room.roomTypeId)?.name }
}

function duplicated(branchId, field, value, exceptId) {
  return rooms.some((r) => r.branchId === branchId && r[field] === value && r.id !== exceptId)
}

export const getBranches = () => delay(toPage(branches, { size: 100 }))
export const getRoomTypes = () => delay(roomTypes)

export function getAdminRooms({ branchId, roomTypeId, status, active, q, page = 0, size = 20 } = {}) {
  const text = (q ?? '').toLowerCase()
  const filtered = rooms
    .filter((r) => r.branchId === Number(branchId))
    .filter((r) => !roomTypeId || r.roomTypeId === Number(roomTypeId))
    .filter((r) => !status || r.status === status)
    .filter((r) => active === undefined || r.active === active)
    .filter((r) => !text || r.number.toLowerCase().includes(text) || r.garageNumber.toLowerCase().includes(text))
    .sort((a, b) => a.number.localeCompare(b.number))
    .map(withType)
  return delay(toPage(filtered, { page, size }))
}

export function createRoom({ branchId, roomTypeId, number, garageNumber }) {
  if (duplicated(branchId, 'number', number)) return apiError(409, 'room_number_taken')
  if (duplicated(branchId, 'garageNumber', garageNumber)) return apiError(409, 'garage_number_taken')
  const room = {
    id: nextId++,
    branchId,
    roomTypeId,
    number,
    garageNumber,
    status: 'AVAILABLE',
    statusSince: new Date().toISOString(),
    maintenanceNote: null,
    active: true,
  }
  rooms.push(room)
  return delay(withType(room))
}

export function updateRoom(id, { roomTypeId, number, garageNumber }) {
  const room = rooms.find((r) => r.id === id)
  if (!room) return apiError(404, 'room_not_found')
  if (['OCCUPIED', 'RESERVED'].includes(room.status)) return apiError(409, 'room_in_use')
  if (duplicated(room.branchId, 'number', number, id)) return apiError(409, 'room_number_taken')
  if (duplicated(room.branchId, 'garageNumber', garageNumber, id)) return apiError(409, 'garage_number_taken')
  Object.assign(room, { roomTypeId, number, garageNumber })
  return delay(withType(room))
}

export function setRoomActive(id, active) {
  const room = rooms.find((r) => r.id === id)
  if (!active && ['OCCUPIED', 'RESERVED', 'CLEANING'].includes(room.status)) return apiError(409, 'room_in_use')
  room.active = active
  return delay(withType(room))
}

export function startMaintenance(id, note) {
  const room = rooms.find((r) => r.id === id)
  if (room.status !== 'AVAILABLE') return apiError(409, 'room_not_available')
  Object.assign(room, { status: 'MAINTENANCE', maintenanceNote: note })
  return delay(withType(room))
}

export function endMaintenance(id) {
  const room = rooms.find((r) => r.id === id)
  if (room.status !== 'MAINTENANCE') return apiError(409, 'room_not_in_maintenance')
  Object.assign(room, { status: 'AVAILABLE', maintenanceNote: null })
  return delay(withType(room))
}

export function getRates() {
  return delay({ roomTypes, stayShifts, rates, overtime, surchargeDays })
}

export function saveRates(changes) {
  rates = changes.rates.map((r) => ({ ...r, validFrom: today }))
  overtime = changes.overtime.map((o) => ({ ...o, validFrom: today }))
  surchargeDays = surchargeDays.map((d) => ({
    ...d,
    percentage: changes.surchargeDays.find((c) => c.isoDay === d.isoDay)?.percentage ?? d.percentage,
  }))
  return getRates()
}
