import http, { cleanParams } from './http'
import { mockBoardRooms } from './mocks/rooms'

// Con VITE_USE_MOCKS=true se usan datos simulados
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

const PAGE_SIZE = 100

// El snapshot del tablero usa nombres propios (scheduledEndAt, alert…); se adaptan a los
// que ya usan las pantallas para no repetir la conversión en cada una
function normalizeRoom(room) {
  if (!room.stay) return room
  return {
    ...room,
    stay: {
      ...room.stay,
      shiftCode: room.stay.shiftCode ?? room.stay.stayShiftCode,
      expectedCheckOutAt: room.stay.expectedCheckOutAt ?? room.stay.scheduledEndAt,
      shiftAlert: room.stay.shiftAlert ?? room.stay.alert,
    },
  }
}

/**
 * Una página del tablero. Si no se envía branchId, el backend usa la sucursal del usuario.
 * Filtros opcionales: roomTypeId, status, q (número o garaje).
 */
export async function getBoardRooms(params = {}) {
  if (useMocks) return mockBoardRooms(params)
  const { data } = await http.get('/api/rooms', { params: cleanParams(params) })
  return { ...data, content: data.content.map(normalizeRoom) }
}

/**
 * Todas las habitaciones de la sucursal con la hora del servidor y el umbral de alerta.
 * { rooms, serverTime, shiftAlertMinutes }
 */
export async function getBoardSnapshot(branchId) {
  const rooms = []
  let serverTime = null
  let shiftAlertMinutes = null
  let page = 0
  let last = false
  while (!last) {
    const result = await getBoardRooms({ branchId, page, size: PAGE_SIZE })
    rooms.push(...result.content)
    serverTime ??= result.serverTime ?? null
    shiftAlertMinutes ??= result.shiftAlertMinutes ?? null
    last = result.last || result.content.length === 0
    page += 1
  }
  return { rooms, serverTime, shiftAlertMinutes }
}

// Para las pantallas que solo necesitan la lista (entrada, reservas)
export async function getAllBoardRooms(branchId) {
  return (await getBoardSnapshot(branchId)).rooms
}
