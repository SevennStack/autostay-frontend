import http, { cleanParams } from './http'
import * as mock from './mocks/inventory'

// El inventario ya existe en el backend (/api/admin/inventory). Falta el ajuste por conteo
// físico (ADJUSTMENT): mientras ADJUSTMENTS_CONNECTED sea false la pantalla no lo ofrece.
// Contrato en docs/contrato-api-inventario.md
export const INVENTORY_CONNECTED = true
export const ADJUSTMENTS_CONNECTED = false
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

// El backend responde lowStock; las pantallas usan belowMinimum
function toRow(balance) {
  return { ...balance, belowMinimum: balance.belowMinimum ?? balance.lowStock }
}

function withUser(item) {
  return { ...item, userName: item.userName ?? (item.userId ? `Usuario ${item.userId}` : '—') }
}

// Existencias de una sucursal, los que están bajo el mínimo primero: { branchId, q, belowMinimum }
export async function getInventory({ branchId, q, belowMinimum } = {}) {
  if (useMocks) return mock.getInventory({ branchId, q, belowMinimum })
  const { data } = await http.get('/api/admin/inventory', {
    params: cleanParams({ branchId, q, lowStock: belowMinimum || undefined, size: 100, sort: 'productName' }),
  })
  return data.content.map(toRow).sort((a, b) => b.belowMinimum - a.belowMinimum)
}

/**
 * Agrega un producto al inventario de la sucursal con existencia cero.
 * 409 inventory_already_exists, 404 active_product_not_found
 */
export async function initializeProduct(branchId, productId, minimumStock) {
  if (useMocks) return mock.initializeProduct(branchId, productId, minimumStock)
  const { data } = await http.post(`/api/admin/inventory/${branchId}/${productId}`, { minimumStock })
  return toRow(data)
}

/**
 * ENTRY: mercadería que entra (cantidad positiva). ADJUSTMENT: conteo físico, todavía sin endpoint.
 * { branchId, productId, type, quantity, note }. Devuelve la existencia actualizada.
 */
export async function registerMovement({ branchId, productId, type, quantity, note }) {
  if (useMocks || (type === 'ADJUSTMENT' && !ADJUSTMENTS_CONNECTED)) {
    return mock.registerMovement({ branchId, productId, type, quantity, note })
  }
  if (type === 'ADJUSTMENT') {
    await http.post(`/api/admin/inventory/${branchId}/${productId}/adjustments`, { quantity, note })
  } else {
    await http.post(`/api/admin/inventory/${branchId}/${productId}/entries`, { quantity, note })
  }
  // la entrada devuelve el movimiento; la pantalla necesita la existencia nueva
  const { data } = await http.get(`/api/admin/inventory/${branchId}/${productId}`)
  return toRow(data)
}

export async function updateMinimumStock(branchId, productId, minimumStock) {
  if (useMocks) return mock.updateMinimumStock(branchId, productId, minimumStock)
  const { data } = await http.put(`/api/admin/inventory/${branchId}/${productId}/minimum`, { minimumStock })
  return toRow(data)
}

// Historial paginado, lo más reciente primero: { branchId, productId, type, page, size }
export async function getMovements(params) {
  if (useMocks) return mock.getMovements(params)
  const { data } = await http.get('/api/admin/inventory/movements', {
    params: cleanParams({ ...params, sort: 'movedAt', direction: 'DESC' }),
  })
  return { ...data, content: data.content.map(withUser) }
}

// Alertas de stock mínimo, abiertas y resueltas: { branchId, resolved }
export async function getStockAlerts(params) {
  if (useMocks) return mock.getStockAlerts(params)
  const { data } = await http.get('/api/admin/inventory/alerts', {
    params: cleanParams({ ...params, size: 100, sort: 'createdAt', direction: 'DESC' }),
  })
  return data.content
}
