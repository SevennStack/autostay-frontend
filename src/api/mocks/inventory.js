import { apiError, delay, toPage } from './paging'
import { db, minutesAgo } from './operation'

// Movimientos de ejemplo anteriores a la sesión
if (!db.movements.length) {
  db.movements.push(
    { id: 1, productId: 1, type: 'ENTRY', quantity: 48, movedAt: minutesAgo(2880), note: 'Compra semanal', userName: 'Administración' },
    { id: 2, productId: 8, type: 'EXIT', quantity: -2, movedAt: minutesAgo(95), note: 'Pedido 68', userName: 'Cocina' },
    { id: 3, productId: 3, type: 'ADJUSTMENT', quantity: -2, movedAt: minutesAgo(1440), note: 'Latas golpeadas', userName: 'Administración' },
  )
}

function row(item) {
  const product = db.products.find((p) => p.id === item.productId)
  return {
    productId: item.productId,
    productName: product?.name ?? '',
    categoryName: db.categories.find((c) => c.id === product?.categoryId)?.name ?? '',
    productActive: product?.active ?? false,
    stock: item.stock,
    minimumStock: item.minimumStock,
    belowMinimum: item.stock < item.minimumStock,
  }
}

function checkAlert(item, before) {
  if (item.stock < item.minimumStock && (before.stock >= before.minimumStock || before.minimumStock !== item.minimumStock)) {
    db.stockAlerts.push({ id: db.stockAlerts.length + 1, productId: item.productId, stock: item.stock, minimumStock: item.minimumStock, createdAt: new Date().toISOString(), resolved: false })
  }
  // una entrada que devuelve la existencia sobre el mínimo resuelve la alerta
  if (item.stock >= item.minimumStock) {
    db.stockAlerts.filter((a) => a.productId === item.productId && !a.resolved).forEach((a) => {
      a.resolved = true
      a.resolvedAt = new Date().toISOString()
    })
  }
}

export function getInventory({ q, belowMinimum } = {}) {
  const text = q?.toLowerCase()
  const list = db.inventory
    .map(row)
    .filter((r) => !text || r.productName.toLowerCase().includes(text))
    .filter((r) => !belowMinimum || r.belowMinimum)
    .sort((a, b) => b.belowMinimum - a.belowMinimum || a.productName.localeCompare(b.productName))
  return delay(list)
}

export function registerMovement({ productId, type, quantity, note }) {
  const item = db.inventory.find((i) => i.productId === Number(productId))
  if (!item) return apiError(404, 'inventory_not_found')
  const amount = Number(quantity)
  if (!Number.isInteger(amount) || amount === 0 || (type === 'ENTRY' && amount < 0)) return apiError(400, 'invalid_request')
  if (item.stock + amount < 0) return apiError(400, 'negative_stock')
  const before = { ...item }
  item.stock += amount
  db.movements.push({ id: db.movements.length + 1, productId: item.productId, type, quantity: amount, movedAt: new Date().toISOString(), note: note || null, userName: 'Administración' })
  checkAlert(item, before)
  return delay(row(item))
}

export function updateMinimumStock(branchId, productId, minimumStock) {
  const item = db.inventory.find((i) => i.productId === Number(productId))
  if (!item) return apiError(404, 'inventory_not_found')
  if (!Number.isInteger(minimumStock) || minimumStock < 0) return apiError(400, 'invalid_request')
  const before = { ...item }
  item.minimumStock = minimumStock
  checkAlert(item, before)
  return delay(row(item))
}

export function getMovements({ productId, type, page = 0, size = 20 } = {}) {
  const list = db.movements
    .filter((m) => !productId || m.productId === Number(productId))
    .filter((m) => !type || m.type === type)
    .map((m) => ({ ...m, productName: db.products.find((p) => p.id === m.productId)?.name ?? '' }))
    .sort((a, b) => b.movedAt.localeCompare(a.movedAt))
  return delay(toPage(list, { page, size }))
}

export function getStockAlerts({ resolved } = {}) {
  const list = db.stockAlerts
    .filter((a) => resolved === undefined || a.resolved === resolved)
    .map((a) => ({ ...a, productName: db.products.find((p) => p.id === a.productId)?.name ?? '' }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return delay(list)
}

export function initializeProduct(branchId, productId, minimumStock) {
  if (db.inventory.some((i) => i.productId === Number(productId))) return apiError(409, 'inventory_already_exists')
  if (!db.products.some((p) => p.id === Number(productId) && p.active)) return apiError(404, 'active_product_not_found')
  const item = { productId: Number(productId), stock: 0, minimumStock }
  db.inventory.push(item)
  return delay(row(item))
}
