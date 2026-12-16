import { apiError, delay } from './paging'

// Mismos turnos que la tabla stay_shift sembrada en el backend
const stayShifts = [
  { id: 1, code: '3H', name: '3 horas', durationMinutes: 180, startTime: null, endTime: null },
  { id: 2, code: '6H', name: '6 horas', durationMinutes: 360, startTime: null, endTime: null },
  { id: 3, code: '12H', name: '12 horas', durationMinutes: 720, startTime: null, endTime: null },
  { id: 4, code: 'NIGHT', name: 'Noche', durationMinutes: null, startTime: '22:00:00', endTime: '06:00:00' },
]

let nextStayId = 1

export const getStayShifts = () => delay(stayShifts)

export function createStay({ roomId, stayShiftId, plate }) {
  // simula el conflicto cuando otra recepcionista ocupa la habitación primero
  if (plate === 'P-OCUPADA') return apiError(409, 'room_not_available')
  const shift = stayShifts.find((s) => s.id === stayShiftId)
  return delay({
    id: nextStayId++,
    roomId,
    stayShiftCode: shift?.code,
    plate: plate ? `${plate.slice(0, 2)}***${plate.slice(-2)}` : null,
    anonymousCode: plate ? null : `ANON-${String(1000 + nextStayId)}`,
    checkInAt: new Date().toISOString(),
    visitsThisMonth: 1,
    frequentCustomerDiscount: false,
  })
}
