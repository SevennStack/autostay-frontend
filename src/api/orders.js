import http, { cleanParams } from './http'
import * as mock from './mocks/orders'

// El backend todavía no publica los pedidos (HU-06-02). Mientras ORDERS_CONNECTED sea
// false se usan datos simulados. Contrato en docs/contrato-api-pedidos.md
export const ORDERS_CONNECTED = false
const useMocks = !ORDERS_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

// { status, stayId, page, size }. status: PENDING, PREPARING, DELIVERED, CANCELLED (acepta varios separados por coma)
export async function getOrders(params = {}) {
  if (useMocks) return mock.getOrders(params)
  const { data } = await http.get('/api/orders', { params: cleanParams(params) })
  return data
}

/**
 * Carga un pedido a una estancia activa (RN-05). origin: RECEPTION o ROOM.
 * items: [{ productId, quantity }]. 409 stay_not_active, 409 insufficient_stock
 */
export async function createOrder({ stayId, origin, items }) {
  if (useMocks) return mock.createOrder({ stayId, origin, items })
  const { data } = await http.post('/api/orders', { stayId, origin, items })
  return data
}

/**
 * Cocina avanza el pedido: PREPARING o DELIVERED (por el pasaplatos).
 * Al entregarlo el servidor descuenta inventario y devuelve lowStockAlerts si algún
 * producto quedó bajo su mínimo.
 */
export async function updateOrderStatus(id, status) {
  if (useMocks) return mock.updateOrderStatus(id, status)
  const { data } = await http.patch(`/api/orders/${id}/status`, { status })
  return data
}

// Solo pedidos que todavía no se entregaron
export async function cancelOrder(id, reason) {
  if (useMocks) return mock.cancelOrder(id, reason)
  const { data } = await http.post(`/api/orders/${id}/cancel`, { reason })
  return data
}
