const formatter = new Intl.NumberFormat('es-GT', { style: 'currency', currency: 'GTQ' })

// 120 → "Q120.00"
export function formatQ(amount) {
  return amount === null || amount === undefined ? '' : formatter.format(Number(amount))
}
