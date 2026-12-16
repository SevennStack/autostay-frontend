import http from './http'
import * as mock from './mocks/stays'

// El backend todavía no publica el catálogo de turnos para recepción ni el registro de
// entradas. Mientras STAYS_CONNECTED sea false se usan datos simulados.
// Contrato propuesto en docs/contrato-api-entradas.md
export const STAYS_CONNECTED = false
const useMocks = !STAYS_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

// Turnos que compra el cliente: 3H, 6H, 12H (duración fija) y NIGHT (horario fijo)
export async function getStayShifts() {
  if (useMocks) return mock.getStayShifts()
  const { data } = await http.get('/api/stay-shifts')
  return data
}

/**
 * Registra la entrada. { roomId, stayShiftId, plate } — plate null = código anónimo.
 * 409 room_not_available si otra recepcionista la ocupó primero.
 */
export async function createStay(stay) {
  if (useMocks) return mock.createStay(stay)
  const { data } = await http.post('/api/stays', stay)
  return data
}
