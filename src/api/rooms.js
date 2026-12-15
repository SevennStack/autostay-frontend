import http, { cleanParams } from './http'
import { mockBoardRooms } from './mocks/rooms'

// Con VITE_USE_MOCKS=true se usan datos simulados
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

const PAGE_SIZE = 100

/**
 * Una página del tablero. Si no se envía branchId, el backend usa la sucursal del usuario.
 * Filtros opcionales: roomTypeId, status, q (número o garaje).
 */
export async function getBoardRooms(params = {}) {
  if (useMocks) return mockBoardRooms(params)
  const { data } = await http.get('/api/rooms', { params: cleanParams(params) })
  return data
}

// El tablero necesita todas las habitaciones de la sucursal; se piden página por página
export async function getAllBoardRooms(branchId) {
  const rooms = []
  let page = 0
  let last = false
  while (!last) {
    const result = await getBoardRooms({ branchId, page, size: PAGE_SIZE })
    rooms.push(...result.content)
    last = result.last || result.content.length === 0
    page += 1
  }
  return rooms
}
