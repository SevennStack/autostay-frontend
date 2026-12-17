import { apiError, delay } from './paging'
import { minutesAgo } from './operation'

const tasks = [
  { id: 81, roomId: 3, roomNumber: '103', roomType: 'Estándar', status: 'IN_PROGRESS', createdAt: minutesAgo(26), assignedAt: minutesAgo(25), startedAt: minutesAgo(18), completedAt: null },
  { id: 84, roomId: 13, roomNumber: '203', roomType: 'Suite', status: 'ASSIGNED', createdAt: minutesAgo(9), assignedAt: minutesAgo(8), startedAt: null, completedAt: null },
  { id: 77, roomId: 5, roomNumber: '105', roomType: 'Estándar', status: 'COMPLETED', createdAt: minutesAgo(150), assignedAt: minutesAgo(149), startedAt: minutesAgo(140), completedAt: minutesAgo(118) },
  { id: 74, roomId: 9, roomNumber: '109', roomType: 'Jacuzzi', status: 'COMPLETED', createdAt: minutesAgo(240), assignedAt: minutesAgo(238), startedAt: minutesAgo(230), completedAt: minutesAgo(199) },
]

const rooms = ['101', '102', '103', '104', '105', '106', '107', '108', '109', '110', '201', '202', '203', '204', '205'].map(
  (number, index) => ({ id: index + 1, number, roomType: index < 5 ? 'Estándar' : index < 10 ? 'Jacuzzi' : 'Suite' }),
)

const faults = [
  { id: 12, roomId: 8, roomNumber: '108', description: 'El jacuzzi no tiene presión.', priority: 'HIGH', status: 'IN_REPAIR', reportedAt: minutesAgo(320), resolvedAt: null },
  { id: 9, roomId: 2, roomNumber: '102', description: 'Foco del baño fundido.', priority: 'LOW', status: 'RESOLVED', reportedAt: minutesAgo(1500), resolvedAt: minutesAgo(1380) },
]
let nextFaultId = 13

const minutesBetween = (from, to) => Math.round((new Date(to) - new Date(from)) / 60_000)

export const getMyTasks = () =>
  delay(tasks.map((t) => ({ ...t, durationMinutes: t.completedAt ? minutesBetween(t.startedAt, t.completedAt) : null })))

export function startTask(id) {
  const task = tasks.find((t) => t.id === Number(id))
  if (!task) return apiError(404, 'cleaning_task_not_found')
  if (task.status !== 'ASSIGNED') return apiError(409, 'cleaning_task_not_assigned')
  task.status = 'IN_PROGRESS'
  task.startedAt = new Date().toISOString()
  return delay(task)
}

export function completeTask(id, notes) {
  const task = tasks.find((t) => t.id === Number(id))
  if (!task) return apiError(404, 'cleaning_task_not_found')
  if (task.status !== 'IN_PROGRESS') return apiError(409, 'cleaning_task_not_started')
  task.status = 'COMPLETED'
  task.completedAt = new Date().toISOString()
  task.notes = notes
  return delay({ ...task, durationMinutes: minutesBetween(task.startedAt, task.completedAt) })
}

export const getBranchRooms = () => delay(rooms)

export function reportFault({ roomId, description, priority }) {
  const room = rooms.find((r) => r.id === Number(roomId))
  if (!room) return apiError(404, 'room_not_found')
  if (!description?.trim()) return apiError(400, 'invalid_request')
  if (faults.some((f) => f.roomId === room.id && f.status !== 'RESOLVED')) return apiError(409, 'fault_already_open')
  const fault = {
    id: nextFaultId++,
    roomId: room.id,
    roomNumber: room.number,
    description: description.trim(),
    priority,
    status: 'OPEN',
    reportedAt: new Date().toISOString(),
    resolvedAt: null,
    roomStatus: 'MAINTENANCE',
  }
  faults.unshift(fault)
  return delay(fault)
}

export const getMyFaultReports = () => delay(faults)
