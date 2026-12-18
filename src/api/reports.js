import http, { cleanParams } from './http'
import * as mock from './mocks/reports'

// El backend todavía no publica los reportes (HU-09-01 y HU-09-02). Mientras
// REPORTS_CONNECTED sea false se usan datos simulados. Contrato en docs/contrato-api-reportes.md
export const REPORTS_CONNECTED = true
const ISO_DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const SHIFT_LABELS = { MORNING: 'Mañana', AFTERNOON: 'Tarde', NIGHT: 'Noche' }
const useMocks = !REPORTS_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

// Los seis reportes del panel gerencial; todos reciben { branchId, from, to } (fechas YYYY-MM-DD)
export const REPORTS = ['occupancy', 'revenue', 'rotation', 'peak-hours', 'cleaning-times', 'consumption']

export async function getReport(name, filters) {
  if (useMocks) return mock.getReport(name, filters)
  const { data } = await http.get(`/api/reports/${name}`, { params: cleanParams(filters) })
  // los turnos del personal llegan con su código (MORNING…)
  if (data.byStaffShift) data.byStaffShift = data.byStaffShift.map((r) => ({ ...r, staffShift: SHIFT_LABELS[r.staffShift] ?? r.staffShift }))
  return data
}

// Top 5 habitaciones más rentables, horarios de mayor demanda y recepcionistas con mejor cuadre
export async function getRankings(filters) {
  if (useMocks) return mock.getRankings(filters)
  const { data } = await http.get('/api/reports/rankings', { params: cleanParams(filters) })
  // el servidor manda "Día 6 12:00 a 14:00" con el día ISO (1 = lunes); se muestra con su nombre
  if (data.topHours) {
    data.topHours = data.topHours.map((h) => ({
      ...h,
      label: h.label.replace(/^Día (\d)\s+/, (_, n) => `${ISO_DAYS[Number(n) - 1] ?? `Día ${n}`}, `),
    }))
  }
  return data
}
