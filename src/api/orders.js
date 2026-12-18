import http from './http'
import * as mock from './mocks/orders'
import { toPage } from './mocks/paging'

// Los pedidos ya existen en el backend: /api/orders, /api/stays/{id}/orders y
// /api/kitchen/orders. Contrato en docs/contrato-api-pedidos.md
export const ORDERS_CONNECTED = true
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

// Adapta OrderResponse a lo que muestran las tarjetas. roomNumber no viene: lo pone quien
// conoce la estancia (recepción) o queda "Estancia N" (cocina no puede leer el tablero)
export function toOrder(o, roomNumber = null) {
  const items = o.items.map((i) => ({
    productId: i.productId,
    name: i.productName ?? i.name,
    quantity: i.quantity,
    unitPrice: Number(i.unitPrice),
  }))
  return {
    ...o,
    items,
    total: Number(o.total),
    roomNumber: o.roomNumber ?? roomNumber ?? null,
  }
}

/**
 * Cocina: pedidos abiertos de la sucursal (PENDING y PREPARING).
 * Se mantiene la forma paginada que usan las pantallas.
 */
export async function getOrders(params = {}) {
  if (useMocks) return mock.getOrders(params)
  const { data } = await http.get('/api/kitchen/orders')
  return toPage(data.map((o) => toOrder(o)), { page: 0, size: 100 })
}

// Pedidos de una estancia, del más reciente al más antiguo
export async function getStayOrders(stayId, roomNumber) {
  if (useMocks) return (await mock.getOrders({ stayId })).content
  const { data } = await http.get(`/api/stays/${stayId}/orders`)
  return data.map((o) => toOrder(o, roomNumber)).sort((a, b) => b.orderedAt.localeCompare(a.orderedAt))
}

/**
 * Carga un pedido a una estancia activa (RN-05). origin: RECEPTION o ROOM.
 * items: [{ productId, quantity }]. El precio y el descuento de inventario los resuelve el servidor.
 */
export async function createOrder({ stayId, origin, items, roomNumber }) {
  if (useMocks) return mock.createOrder({ stayId, origin, items })
  const { data } = await http.post('/api/orders', { stayId, origin, items })
  return toOrder(data, roomNumber)
}

// Cocina avanza el pedido: PREPARING o DELIVERED (por el pasaplatos)
export async function updateOrderStatus(id, status) {
  if (useMocks) return mock.updateOrderStatus(id, status)
  const { data } = await http.patch(`/api/kitchen/orders/${id}/status`, { status })
  return { ...toOrder(data), lowStockAlerts: data.lowStockAlerts ?? [] }
}

// Solo pedidos que todavía no se entregaron; el inventario se devuelve con una entrada
export async function cancelOrder(id) {
  if (useMocks) return mock.cancelOrder(id)
  const { data } = await http.post(`/api/orders/${id}/cancel`)
  return toOrder(data)
}

// Cocina: lo que ya entregó hoy en su sucursal (GET /api/orders?status=DELIVERED)
export async function getDeliveredToday() {
  const today = new Date().toDateString()
  const list = useMocks
    ? (await mock.getOrders({ status: 'DELIVERED' })).content
    : (await http.get('/api/orders', { params: { status: 'DELIVERED' } })).data.map((o) => toOrder(o))
  return list
    .filter((o) => o.deliveredAt && new Date(o.deliveredAt).toDateString() === today)
    .sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt))
}
