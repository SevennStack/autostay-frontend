import http from './http'
import * as mock from './mocks/housekeeping'

// El backend todavía no publica limpieza ni fallas (HU-07-01 y HU-07-02). Mientras
// HOUSEKEEPING_CONNECTED sea false se usan datos simulados. Contrato en docs/contrato-api-limpieza.md
export const HOUSEKEEPING_CONNECTED = true
const useMocks = !HOUSEKEEPING_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

// Algunas listas vienen paginadas; las pantallas trabajan con el arreglo
const list = (data) => data.content ?? data
const ALL = { size: 100 }
const withDuration = (t) => ({ ...t, durationMinutes: t.durationMinutes === null ? null : Number(t.durationMinutes) })

// Tareas de la camarera autenticada: abiertas (ASSIGNED, IN_PROGRESS) y las terminadas hoy
export async function getMyTasks() {
  if (useMocks) return mock.getMyTasks()
  const { data } = await http.get('/api/cleaning-tasks/mine', { params: ALL })
  return list(data).map(withDuration)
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
  return withDuration(data)
}

// Habitaciones de la sucursal para reportar una falla: solo número y tipo
export async function getBranchRooms() {
  if (useMocks) return mock.getBranchRooms()
  const { data } = await http.get('/api/housekeeping/rooms', { params: ALL })
  return list(data)
}

// { roomId, description, priority: LOW | MEDIUM | HIGH }. La habitación sale de venta.
export async function reportFault(fault) {
  if (useMocks) return mock.reportFault(fault)
  const { data } = await http.post('/api/fault-reports', fault)
  return data
}

export async function getMyFaultReports() {
  if (useMocks) return mock.getMyFaultReports()
  const { data } = await http.get('/api/fault-reports/mine', { params: ALL })
  return list(data)
}

// Supervisión (gerencia): tareas de la sucursal, asignación y seguimiento de fallas

// { status } acepta varios separados por coma: PENDING, ASSIGNED, IN_PROGRESS, COMPLETED
export async function getBranchCleaningTasks(params = {}) {
  if (useMocks) return mock.getBranchCleaningTasks(params)
  const { data } = await http.get('/api/cleaning-tasks', { params: { ...ALL, ...params } })
  return list(data).map(withDuration)
}

// Camareras activas de la sucursal con cuántas tareas abiertas tienen
export async function getHousekeepers() {
  if (useMocks) return mock.getHousekeepers()
  const { data } = await http.get('/api/housekeepers', { params: ALL })
  return list(data)
}

// 409 cleaning_task_already_completed si ya terminó
export async function assignTask(id, housekeeperId) {
  if (useMocks) return mock.assignTask(id, housekeeperId)
  const { data } = await http.patch(`/api/cleaning-tasks/${id}/assignee`, { housekeeperId })
  return data
}

// Fallas de la sucursal: { status } OPEN, IN_REPAIR, RESOLVED
export async function getFaultReports(params = {}) {
  if (useMocks) return mock.getFaultReports(params)
  const { data } = await http.get('/api/fault-reports', { params: { ...ALL, ...params } })
  return list(data)
}

// IN_REPAIR o RESOLVED; al resolver, la habitación vuelve a Libre
export async function updateFaultStatus(id, status, resolutionNotes) {
  if (useMocks) return mock.updateFaultStatus(id, status, resolutionNotes)
  const { data } = await http.patch(`/api/fault-reports/${id}/status`, { status, resolutionNotes })
  return data
}
