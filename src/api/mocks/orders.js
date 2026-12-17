import { apiError, delay, toPage } from './paging'
import { db, orderTotal } from './operation'

function view(order) {
  const stay = db.stays.find((s) => s.id === order.stayId)
  return {
    ...order,
    roomNumber: stay?.roomNumber ?? '—',
    total: orderTotal(order),
    requiresKitchen: order.items.some((item) => db.products.find((p) => p.id === item.productId)?.requiresKitchen),
  }
}

export function getOrders({ status, stayId, page = 0, size = 30 } = {}) {
  const statuses = status ? status.split(',') : null
  const list = db.orders
    .filter((o) => !statuses || statuses.includes(o.status))
    .filter((o) => !stayId || o.stayId === Number(stayId))
    .map(view)
    .sort((a, b) => b.orderedAt.localeCompare(a.orderedAt))
  return delay(toPage(list, { page, size }))
}

export function createOrder({ stayId, origin, items }) {
  const stay = db.stays.find((s) => s.id === Number(stayId))
  // la base lo impide con el trigger fn_require_active_stay_for_order (RN-05)
  if (!stay || stay.status !== 'ACTIVE') return apiError(409, 'stay_not_active')
  if (!items?.length) return apiError(400, 'invalid_request')
  for (const item of items) {
    const stock = db.inventory.find((i) => i.productId === item.productId)
    if (!stock || stock.stock < item.quantity) return apiError(409, 'insufficient_stock')
  }
  const order = {
    id: db.nextOrderId++,
    stayId: stay.id,
    origin,
    status: 'PENDING',
    orderedAt: new Date().toISOString(),
    deliveredAt: null,
    items: items.map((item) => {
      const product = db.products.find((p) => p.id === item.productId)
      return { productId: product.id, name: product.name, quantity: item.quantity, unitPrice: product.price }
    }),
  }
  db.orders.push(order)
  return delay(view(order))
}

const NEXT = { PENDING: ['PREPARING', 'DELIVERED'], PREPARING: ['DELIVERED'] }

export function updateOrderStatus(id, status) {
  const order = db.orders.find((o) => o.id === Number(id))
  if (!order) return apiError(404, 'order_not_found')
  if (!NEXT[order.status]?.includes(status)) return apiError(409, 'invalid_order_status')
  order.status = status
  const lowStockAlerts = []
  if (status === 'DELIVERED') {
    order.deliveredAt = new Date().toISOString()
    // descuenta inventario y genera la alerta si queda bajo el mínimo (trigger de V12)
    for (const item of order.items) {
      const stock = db.inventory.find((i) => i.productId === item.productId)
      if (!stock) continue
      const before = stock.stock
      stock.stock = Math.max(0, stock.stock - item.quantity)
      db.movements.push({
        id: db.movements.length + 1,
        productId: item.productId,
        type: 'EXIT',
        quantity: -item.quantity,
        movedAt: order.deliveredAt,
        note: `Pedido ${order.id}`,
        userName: 'Cocina',
      })
      if (stock.stock < stock.minimumStock && before >= stock.minimumStock) {
        const alert = { id: db.stockAlerts.length + 1, productId: item.productId, stock: stock.stock, minimumStock: stock.minimumStock, createdAt: order.deliveredAt, resolved: false }
        db.stockAlerts.push(alert)
        lowStockAlerts.push({ productName: item.name, stock: stock.stock, minimumStock: stock.minimumStock })
      }
    }
  }
  return delay({ ...view(order), lowStockAlerts })
}

export function cancelOrder(id, reason) {
  const order = db.orders.find((o) => o.id === Number(id))
  if (!order) return apiError(404, 'order_not_found')
  if (!['PENDING', 'PREPARING'].includes(order.status)) return apiError(409, 'order_already_delivered')
  order.status = 'CANCELLED'
  order.cancelReason = reason
  return delay(view(order))
}
