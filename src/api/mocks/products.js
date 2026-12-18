import { apiError, delay, toPage } from './paging'
import { db } from './operation'

let nextProductId = 11

function withCategory(product) {
  const stock = db.inventory.find((i) => i.productId === product.id)
  return {
    ...product,
    categoryName: db.categories.find((c) => c.id === product.categoryId)?.name ?? '',
    stock: stock?.stock ?? 0,
  }
}

export const getProductCategories = () => delay(db.categories)

export const getMenu = () => delay(db.products.filter((p) => p.active).map(withCategory))

export function getAdminProducts({ q, categoryId, active, page = 0, size = 20 } = {}) {
  const text = q?.toLowerCase()
  const list = db.products
    .filter((p) => !text || p.name.toLowerCase().includes(text))
    .filter((p) => !categoryId || p.categoryId === Number(categoryId))
    .filter((p) => active === undefined || p.active === active)
    .map(withCategory)
    .sort((a, b) => a.name.localeCompare(b.name))
  return delay(toPage(list, { page, size }))
}

function validate({ name, price, categoryId }, id = null) {
  if (!name?.trim() || !(Number(price) > 0) || !categoryId) return apiError(400, 'invalid_request')
  if (db.products.some((p) => p.id !== id && p.name.toLowerCase() === name.trim().toLowerCase())) {
    return apiError(409, 'product_name_taken')
  }
  return null
}

export function createProduct(product) {
  const error = validate(product)
  if (error) return error
  const created = { id: nextProductId++, ...product, name: product.name.trim(), price: Number(product.price), active: true }
  db.products.push(created)
  db.inventory.push({ productId: created.id, stock: 0, minimumStock: 0 })
  return delay(withCategory(created))
}

export function updateProduct(id, product) {
  const current = db.products.find((p) => p.id === Number(id))
  if (!current) return apiError(404, 'product_not_found')
  const error = validate(product, current.id)
  if (error) return error
  Object.assign(current, { ...product, name: product.name.trim(), price: Number(product.price) })
  return delay(withCategory(current))
}

export function setProductActive(id, active) {
  const current = db.products.find((p) => p.id === Number(id))
  if (!current) return apiError(404, 'product_not_found')
  current.active = active
  return delay(withCategory(current))
}
