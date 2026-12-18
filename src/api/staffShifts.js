import http from './http'
import * as mock from './mocks/staffShifts'

// Catálogo de turnos del personal para el Administrador: /api/admin/staff-shifts.
// Con VITE_USE_MOCKS=true se usan datos simulados.
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

// [{ id, name: 'MORNING' | 'AFTERNOON' | 'NIGHT', startTime: '06:00:00', endTime: '14:00:00', assignedStaff }]
export async function getAdminStaffShifts() {
  if (useMocks) return mock.getAdminStaffShifts()
  const { data } = await http.get('/api/admin/staff-shifts')
  return data
}

// { startTime: '07:00', endTime: '15:00' }. Devuelve todos los turnos ya actualizados.
// 409 staff_shift_overlap si se cruza con otro turno, 400 invalid_request si inicio y fin son iguales
export async function updateStaffShiftTimes(id, times) {
  if (useMocks) return mock.updateStaffShiftTimes(id, times)
  const { data } = await http.put(`/api/admin/staff-shifts/${id}`, times)
  return data
}
