import http, { cleanParams } from './http'
import * as mock from './mocks/admin'

const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

// Las sucursales vienen paginadas; para los selectores basta con la primera página de 100.
// Recepción solo recibe su propia sucursal.
export async function getBranches(q) {
  if (useMocks) return (await mock.getBranches()).content
  const { data } = await http.get('/api/branches', { params: cleanParams({ q, size: 100 }) })
  return data.content
}

// Catálogo pequeño, el backend lo devuelve completo y sin paginar
export async function getRoomTypes() {
  if (useMocks) return mock.getRoomTypes()
  const { data } = await http.get('/api/room-types')
  return data
}
