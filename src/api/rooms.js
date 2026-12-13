import http from './http'
import { mockRooms } from './mocks/rooms'

// Con VITE_USE_MOCKS=true se usan datos simulados mientras el backend
// no publique el endpoint. El contrato está en docs/contrato-api-habitaciones.md
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

/**
 * Habitaciones de una sucursal con su estado actual.
 * Si no se envía branchId, el backend usa la sucursal del usuario.
 */
export async function getRooms(branchId) {
  if (useMocks) return mockRooms()
  const { data } = await http.get('/api/rooms', { params: branchId ? { branchId } : {} })
  return data
}
