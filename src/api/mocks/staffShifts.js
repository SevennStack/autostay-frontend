import { apiError, delay } from './paging'

// Turnos ficticios en memoria; se pierden al recargar
const shifts = [
  { id: 1, name: 'MORNING', startTime: '06:00:00', endTime: '14:00:00', assignedStaff: 4 },
  { id: 2, name: 'AFTERNOON', startTime: '14:00:00', endTime: '22:00:00', assignedStaff: 2 },
  { id: 3, name: 'NIGHT', startTime: '22:00:00', endTime: '06:00:00', assignedStaff: 1 },
]

const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

// Rangos [inicio, fin) dentro del día; un turno que cruza la medianoche se parte en dos
function segments(start, end) {
  const from = minutes(start)
  const to = minutes(end)
  return from < to ? [[from, to]] : [[from, 1440], [0, to]]
}

const overlaps = (a, b) =>
  segments(a.startTime, a.endTime).some(([s1, e1]) => segments(b.startTime, b.endTime).some(([s2, e2]) => s1 < e2 && s2 < e1))

export const getAdminStaffShifts = () => delay(shifts)

export function updateStaffShiftTimes(id, { startTime, endTime }) {
  const shift = shifts.find((s) => s.id === id)
  if (!shift) return apiError(404, 'staff_shift_not_found')
  if (startTime === endTime) return apiError(400, 'invalid_request')
  const changed = { startTime: `${startTime}:00`, endTime: `${endTime}:00` }
  if (shifts.some((s) => s.id !== id && overlaps(changed, s))) return apiError(409, 'staff_shift_overlap')
  Object.assign(shift, changed)
  return delay(shifts)
}
