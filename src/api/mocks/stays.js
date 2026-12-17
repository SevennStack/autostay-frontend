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

// Misma forma que CheckInResponse del backend
export function checkIn({ roomId, stayShiftId, licensePlate }) {
  // simula el conflicto cuando otra recepcionista ocupa la habitación primero
  if (licensePlate === 'P-OCUPADA') return apiError(409, 'room_not_available')
  const shift = stayShifts.find((s) => s.id === stayShiftId)
  const checkInAt = new Date()
  const minutes = shift?.durationMinutes ?? 480
  return delay({
    stayId: nextStayId++,
    roomId,
    customerId: 1,
    stayShiftId,
    checkInAt: checkInAt.toISOString(),
    scheduledEndAt: new Date(checkInAt.getTime() + minutes * 60_000).toISOString(),
    rateId: 1,
    overtimeRateId: 1,
    surchargePercentage: 0,
    status: 'ACTIVE',
  })
}
