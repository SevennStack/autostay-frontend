import http from './http'
import * as mock from './mocks/products'
import { toPage } from './mocks/paging'

// El catálogo ya existe en el backend: /api/admin/products, /api/admin/product-categories
// (administrador) y /api/catalog/products (recepción y cocina). Contrato en docs/contrato-api-pedidos.md
export const PRODUCTS_CONNECTED = true
const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

// El backend anida la categoría; las pantallas usan categoryId y categoryName
function toProduct(p) {
  return {
    ...p,
    categoryId: p.categoryId ?? p.category?.id,
    categoryName: p.categoryName ?? p.category?.name ?? '',
    price: Number(p.price),
    stock: p.stock ?? null, // la carta no trae existencias; el servidor rechaza si no alcanza
  }
}

export async function getProductCategories() {
  if (useMocks) return mock.getProductCategories()
  const { data } = await http.get('/api/admin/product-categories')
  return data
}

// Carta para recepción y cocina: solo productos activos
export async function getMenu() {
  if (useMocks) return mock.getMenu()
  const { data } = await http.get('/api/catalog/products')
  return data.map(toProduct)
}

// Administración: { q, categoryId, active, page, size }. El backend devuelve la lista completa
// (el catálogo es pequeño), así que los filtros y la paginación se aplican aquí
export async function getAdminProducts({ q, categoryId, active, page = 0, size = 20 } = {}) {
  if (useMocks) return mock.getAdminProducts({ q, categoryId, active, page, size })
  const { data } = await http.get('/api/admin/products')
  const text = q?.toLowerCase()
  const list = data
    .map(toProduct)
    .filter((p) => !text || p.name.toLowerCase().includes(text))
    .filter((p) => !categoryId || p.categoryId === Number(categoryId))
    .filter((p) => active === undefined || p.active === active)
    .sort((a, b) => a.name.localeCompare(b.name))
  return toPage(list, { page, size })
}

// { categoryId, name, price, requiresKitchen }. 409 product_name_taken
export async function createProduct(product) {
  if (useMocks) return mock.createProduct(product)
  const { data } = await http.post('/api/admin/products', product)
  return toProduct(data)
}

export async function updateProduct(id, product) {
  if (useMocks) return mock.updateProduct(id, product)
  const { data } = await http.put(`/api/admin/products/${id}`, product)
  return toProduct(data)
}

// Los productos no se borran: se desactivan para conservar el historial de pedidos
export async function setProductActive(id, active) {
  if (useMocks) return mock.setProductActive(id, active)
  const { data } = await http.patch(`/api/admin/products/${id}/active`, { active })
  return toProduct(data)
}
