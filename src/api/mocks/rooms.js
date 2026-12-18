import { delay, toPage } from './paging'

// Datos ficticios con la misma forma que GET /api/rooms.
// Las horas se calculan desde "ahora" para que los contadores avancen.
const MIN = 60_000

function at(minutesFromNow) {
  return new Date(Date.now() + minutesFromNow * MIN).toISOString()
}

const ROOMS = [
  { number: '101', type: 'Estándar', status: 'AVAILABLE', since: -25 },
  { number: '102', type: 'Estándar', status: 'OCCUPIED', since: -170, stay: ['P-***34', '6H', 190] },
  { number: '103', type: 'Estándar', status: 'CLEANING', since: -18, cleaning: 'María G.' },
  { number: '104', type: 'Estándar', status: 'OCCUPIED', since: -172, stay: ['P-***12', '3H', 8] },
  { number: '105', type: 'Estándar', status: 'AVAILABLE', since: -4 },
  { number: '106', type: 'Jacuzzi', status: 'RESERVED', since: -40, reservation: [6] },
  { number: '107', type: 'Jacuzzi', status: 'OCCUPIED', since: -175, stay: ['P-***78', '12H', 545] },
  { number: '108', type: 'Jacuzzi', status: 'MAINTENANCE', since: -320, note: 'Jacuzzi sin presión' },
  { number: '109', type: 'Jacuzzi', status: 'AVAILABLE', since: -62 },
  { number: '110', type: 'Jacuzzi', status: 'OCCUPIED', since: -60, stay: ['P-***47', '3H', 120] },
  { number: '201', type: 'Suite', status: 'OCCUPIED', since: -253, stay: ['P-***90', '6H', 107] },
  { number: '202', type: 'Suite', status: 'AVAILABLE', since: -70 },
  { number: '203', type: 'Suite', status: 'CLEANING', since: -32, cleaning: 'Rosa P.' },
  { number: '204', type: 'Suite', status: 'OCCUPIED', since: -192, stay: ['P-***55', '3H', -12] },
  { number: '205', type: 'Suite', status: 'AVAILABLE', since: -12 },
]

export function mockBoardRooms({ roomTypeId, status, page = 0, size = 20 } = {}) {
  const rooms = ROOMS.map((room, index) => ({
    id: index + 1,
    branchId: 1,
    number: room.number,
    garageNumber: `G${room.number}`,
    roomType: room.type,
    status: room.status,
    statusSince: at(room.since),
    stay: room.stay
      ? {
          id: 500 + index,
          plate: room.stay[0],
          shiftCode: room.stay[1],
          checkInAt: at(room.since),
          expectedCheckOutAt: at(room.stay[2]),
        }
      : null,
    reservation: room.reservation
      ? { id: 900 + index, expectedArrivalAt: at(room.reservation[0] - 20), expiresAt: at(room.reservation[0]) }
      : null,
    housekeeper: room.cleaning ?? null,
    maintenanceNote: room.note ?? null,
  }))
  const TYPE_IDS = { Estándar: 1, Jacuzzi: 2, Suite: 3 }
  const filtered = rooms
    .filter((room) => !roomTypeId || TYPE_IDS[room.roomType] === Number(roomTypeId))
    .filter((room) => !status || room.status === status)
  return delay(toPage(filtered, { page, size }))
}
