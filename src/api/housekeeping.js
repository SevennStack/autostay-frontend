import http from './http'
import * as mock from './mocks/housekeeping'

// El backend todavía no publica limpieza ni fallas (HU-07-01 y HU-07-02). Mientras
// HOUSEKEEPING_CONNECTED sea false se usan datos simulados. Contrato en docs/contrato-api-limpieza.md
export const HOUSEKEEPING_CONNECTED = false
const useMocks = !HOUSEKEEPING_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

// Tareas de la camarera autenticada: abiertas (ASSIGNED, IN_PROGRESS) y las terminadas hoy
export async function getMyTasks() {
  if (useMocks) return mock.getMyTasks()
  const { data } = await http.get('/api/cleaning-tasks/mine')
  return data
}

export async function startTask(id) {
  if (useMocks) return mock.startTask(id)
  const { data } = await http.post(`/api/cleaning-tasks/${id}/start`)
  return data
}

// Confirma que la habitación quedó lista: pasa a Libre y se puede vender (RN-03)
export async function completeTask(id, notes) {
  if (useMocks) return mock.completeTask(id, notes)
  const { data } = await http.post(`/api/cleaning-tasks/${id}/complete`, { notes })
  return data
}

// Habitaciones de la sucursal para reportar una falla: solo número y tipo
export async function getBranchRooms() {
  if (useMocks) return mock.getBranchRooms()
  const { data } = await http.get('/api/housekeeping/rooms')
  return data
}

// { roomId, description, priority: LOW | MEDIUM | HIGH }. La habitación sale de venta.
export async function reportFault(fault) {
  if (useMocks) return mock.reportFault(fault)
  const { data } = await http.post('/api/fault-reports', fault)
  return data
}

export async function getMyFaultReports() {
  if (useMocks) return mock.getMyFaultReports()
  const { data } = await http.get('/api/fault-reports/mine')
  return data
}
