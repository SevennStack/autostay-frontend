import http, { cleanParams } from './http'
import * as mock from './mocks/products'

// El backend todavía no publica el catálogo de productos (HU-06-01). Mientras
// PRODUCTS_CONNECTED sea false se usan datos simulados. Contrato en docs/contrato-api-pedidos.md
export const PRODUCTS_CONNECTED = false
const useMocks = !PRODUCTS_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

export async function getProductCategories() {
  if (useMocks) return mock.getProductCategories()
  const { data } = await http.get('/api/product-categories')
  return data
}

// Carta para recepción y cocina: solo productos activos, con existencias de la sucursal
export async function getMenu() {
  if (useMocks) return mock.getMenu()
  const { data } = await http.get('/api/products', { params: { active: true } })
  return data
}

// Administración: { q, categoryId, active, page, size }
export async function getAdminProducts(params = {}) {
  if (useMocks) return mock.getAdminProducts(params)
  const { data } = await http.get('/api/admin/products', { params: cleanParams(params) })
  return data
}

// { categoryId, name, price, requiresKitchen }. 409 product_name_taken
export async function createProduct(product) {
  if (useMocks) return mock.createProduct(product)
  const { data } = await http.post('/api/admin/products', product)
  return data
}

export async function updateProduct(id, product) {
  if (useMocks) return mock.updateProduct(id, product)
  const { data } = await http.put(`/api/admin/products/${id}`, product)
  return data
}

// Los productos no se borran: se desactivan para conservar el historial de pedidos
export async function setProductActive(id, active) {
  if (useMocks) return mock.setProductActive(id, active)
  const { data } = await http.patch(`/api/admin/products/${id}/active`, { active })
  return data
}
