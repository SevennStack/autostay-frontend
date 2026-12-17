import http from './http'
import * as mock from './mocks/stays'

const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

// El backend todavía no publica el catálogo de turnos para recepción (solo existe dentro de
// /api/admin/rates, exclusivo del administrador). Mientras tanto se usa el mismo catálogo
// sembrado en stay_shift (V10). Contrato en docs/contrato-api-entradas.md
export const SHIFTS_CONNECTED = false

// Turnos que compra el cliente: 3H, 6H, 12H (duración fija) y NIGHT (horario fijo)
export async function getStayShifts() {
  if (useMocks || !SHIFTS_CONNECTED) return mock.getStayShifts()
  const { data } = await http.get('/api/stay-shifts')
  return data
}

/**
 * Registra la entrada: { roomId, stayShiftId, licensePlate, anonymousCode }.
 * Se necesita la placa, el código anónimo o ambos. La hora la pone el servidor.
 * Errores: 409 room_not_available (otra recepcionista la ocupó o no está libre),
 * 409 customer_identifier_conflict, 400 outside_stay_shift_schedule, invalid_license_plate.
 */
export async function checkIn(entry) {
  if (useMocks) return mock.checkIn(entry)
  const { data } = await http.post('/api/stays/check-in', entry)
  return data
}
