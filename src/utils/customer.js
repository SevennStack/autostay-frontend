// Identificación mínima del cliente (RN-07): placa del vehículo o código anónimo
export const PLATE_PATTERN = /^[A-Z0-9-]{5,10}$/
export const CODE_PATTERN = /^[A-Z0-9-]{4,12}$/

export const PLATE_HINT = 'De 5 a 10 caracteres: letras, números o guion. Ejemplo: P-123ABC.'
export const CODE_HINT = 'De 4 a 12 caracteres: letras, números o guion. Puedes generar uno.'

// Código corto y fácil de dictar para el cliente que no quiere dar su placa
export function generateCustomerCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const values = crypto.getRandomValues(new Uint32Array(8))
  const raw = Array.from(values, (v) => chars[v % chars.length]).join('')
  return `${raw.slice(0, 4)}-${raw.slice(4)}`
}
