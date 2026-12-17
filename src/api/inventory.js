import http, { cleanParams } from './http'
import * as mock from './mocks/inventory'

// El backend todavía no publica el inventario (HU-08-01). Mientras INVENTORY_CONNECTED sea
// false se usan datos simulados. Contrato en docs/contrato-api-inventario.md
export const INVENTORY_CONNECTED = false
const useMocks = !INVENTORY_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

// Existencias de una sucursal: { branchId, q, belowMinimum }
export async function getInventory(params) {
  if (useMocks) return mock.getInventory(params)
  const { data } = await http.get('/api/admin/inventory', { params: cleanParams(params) })
  return data
}

/**
 * Entrada de mercadería (ENTRY, cantidad positiva) o ajuste por conteo (ADJUSTMENT, puede ser negativo).
 * { branchId, productId, type, quantity, note }. Devuelve la existencia actualizada.
 * 400 negative_stock si el ajuste dejaría la existencia bajo cero.
 */
export async function registerMovement(movement) {
  if (useMocks) return mock.registerMovement(movement)
  const { data } = await http.post('/api/admin/inventory/movements', movement)
  return data
}

export async function updateMinimumStock(branchId, productId, minimumStock) {
  if (useMocks) return mock.updateMinimumStock(branchId, productId, minimumStock)
  const { data } = await http.put(`/api/admin/inventory/${branchId}/${productId}/minimum`, { minimumStock })
  return data
}

// Historial paginado: { branchId, productId, type, page, size }
export async function getMovements(params) {
  if (useMocks) return mock.getMovements(params)
  const { data } = await http.get('/api/admin/inventory/movements', { params: cleanParams(params) })
  return data
}

// Alertas de stock mínimo (stock_alert): { branchId, resolved }
export async function getStockAlerts(params) {
  if (useMocks) return mock.getStockAlerts(params)
  const { data } = await http.get('/api/admin/inventory/alerts', { params: cleanParams(params) })
  return data
}
