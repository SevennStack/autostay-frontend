// Arma una respuesta paginada igual a la del backend: { content, page, size, ... }
export function toPage(items, { page = 0, size = 20 } = {}) {
  const totalElements = items.length
  const totalPages = Math.max(1, Math.ceil(totalElements / size))
  const content = items.slice(page * size, page * size + size)
  return { content, page, size, totalElements, totalPages, first: page === 0, last: page >= totalPages - 1 }
}

export function delay(value, ms = 250) {
  return new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), ms))
}

// Imita un error de axios para que las pantallas lo manejen igual que uno real
export function apiError(status, code) {
  const error = new Error(code)
  error.response = { status, data: { code } }
  return Promise.reject(error)
}
