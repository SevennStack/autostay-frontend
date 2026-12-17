// Estado simulado de la operación de una sucursal, compartido por las pantallas que aún no
// tienen backend (salida, caja, pedidos, reservas). Así un pedido cargado en Pedidos
// aparece en el cobro de Salida, y un cobro en efectivo sube el esperado de Caja.
// Todos los datos son ficticios.

const MIN = 60_000

export const minutesAgo = (minutes) => new Date(Date.now() - minutes * MIN).toISOString()

// Tarifas de ejemplo de la tabla del enunciado (entre semana)
export const MOCK_RATES = {
  Estándar: { '3H': 120, '6H': 200, '12H': 300, NIGHT: 350, overtime: 40 },
  Jacuzzi: { '3H': 180, '6H': 300, '12H': 450, NIGHT: 500, overtime: 60 },
  Suite: { '3H': 250, '6H': 400, '12H': 600, NIGHT: 700, overtime: 80 },
}

export const SHIFT_NAMES = { '3H': '3 horas', '6H': '6 horas', '12H': '12 horas', NIGHT: 'Noche' }
export const SHIFT_MINUTES = { '3H': 180, '6H': 360, '12H': 720, NIGHT: 480 }

function stay(id, roomId, roomNumber, roomType, plate, shiftCode, startedMinutesAgo, extra = {}) {
  const checkInAt = minutesAgo(startedMinutesAgo)
  return {
    id,
    roomId,
    roomNumber,
    roomType,
    plate,
    stayShiftCode: shiftCode,
    stayShiftName: SHIFT_NAMES[shiftCode],
    checkInAt,
    scheduledEndAt: new Date(new Date(checkInAt).getTime() + SHIFT_MINUTES[shiftCode] * MIN).toISOString(),
    visitsThisMonth: 1,
    appliedDeposit: 0,
    status: 'ACTIVE',
    ...extra,
  }
}

export const db = {
  stays: [
    stay(501, 2, '102', 'Estándar', 'P-***234', '6H', 170),
    // 3 h 40 min en un turno de 3 h: escenario de la demo, Q150 (RN-02)
    stay(503, 4, '104', 'Estándar', 'P-***812', '3H', 220),
    stay(506, 7, '107', 'Jacuzzi', 'M-***678', '12H', 175),
    stay(509, 10, '110', 'Jacuzzi', null, '3H', 60, { anonymousCode: 'K7QD-2MXA' }),
    // quinta visita del mes: 10 % de descuento (RN-07)
    stay(510, 11, '201', 'Suite', 'P-***590', '6H', 253, { visitsThisMonth: 5 }),
    stay(513, 14, '204', 'Suite', 'C-***455', '3H', 192, { appliedDeposit: 75 }),
  ],

  orders: [
    {
      id: 71,
      stayId: 509,
      origin: 'ROOM',
      status: 'DELIVERED',
      orderedAt: minutesAgo(40),
      deliveredAt: minutesAgo(28),
      items: [
        { productId: 1, name: 'Cerveza nacional', quantity: 2, unitPrice: 20 },
        { productId: 6, name: 'Nachos con queso', quantity: 1, unitPrice: 45 },
      ],
    },
    // todavía en cocina: bloquea la salida hasta entregarlo o anularlo (RN-05)
    {
      id: 72,
      stayId: 506,
      origin: 'RECEPTION',
      status: 'PREPARING',
      orderedAt: minutesAgo(12),
      deliveredAt: null,
      items: [{ productId: 7, name: 'Club sándwich', quantity: 1, unitPrice: 55 }],
    },
  ],

  // caja abierta de la recepcionista; se puede cerrar desde Caja
  cashShift: {
    id: 31,
    branchId: 1,
    cashierName: 'Recepción 1',
    staffShift: 'Tarde',
    openedAt: minutesAgo(300),
    openingAmount: 500,
    status: 'OPEN',
  },

  charges: [],
  nextChargeId: 1,
  nextReceipt: 1043,

  categories: [
    { id: 1, name: 'Bebidas' },
    { id: 2, name: 'Snacks' },
    { id: 3, name: 'Cocina' },
    { id: 4, name: 'Cuidado personal' },
  ],

  // requiresKitchen: lo prepara cocina; los demás se entregan directo del almacén
  products: [
    { id: 1, categoryId: 1, name: 'Cerveza nacional', price: 20, requiresKitchen: false, active: true },
    { id: 2, categoryId: 1, name: 'Agua pura 600 ml', price: 10, requiresKitchen: false, active: true },
    { id: 3, categoryId: 1, name: 'Gaseosa lata', price: 12, requiresKitchen: false, active: true },
    { id: 4, categoryId: 1, name: 'Vino tinto copa', price: 35, requiresKitchen: false, active: true },
    { id: 5, categoryId: 2, name: 'Papas fritas bolsa', price: 15, requiresKitchen: false, active: true },
    { id: 6, categoryId: 3, name: 'Nachos con queso', price: 45, requiresKitchen: true, active: true },
    { id: 7, categoryId: 3, name: 'Club sándwich', price: 55, requiresKitchen: true, active: true },
    { id: 8, categoryId: 3, name: 'Alitas BBQ', price: 65, requiresKitchen: true, active: true },
    { id: 9, categoryId: 4, name: 'Kit de aseo', price: 25, requiresKitchen: false, active: true },
    { id: 10, categoryId: 2, name: 'Chocolate', price: 12, requiresKitchen: false, active: false },
  ],

  // existencias de la sucursal 1 (inventory)
  inventory: [
    { productId: 1, stock: 48, minimumStock: 24 },
    { productId: 2, stock: 60, minimumStock: 30 },
    { productId: 3, stock: 26, minimumStock: 24 },
    { productId: 4, stock: 9, minimumStock: 6 },
    { productId: 5, stock: 31, minimumStock: 12 },
    { productId: 6, stock: 14, minimumStock: 8 },
    { productId: 7, stock: 7, minimumStock: 6 },
    { productId: 8, stock: 4, minimumStock: 6 },
    { productId: 9, stock: 18, minimumStock: 10 },
    { productId: 10, stock: 0, minimumStock: 0 },
  ],

  stockAlerts: [{ id: 1, productId: 8, stock: 4, minimumStock: 6, createdAt: minutesAgo(90), resolved: false }],
  movements: [],
  nextOrderId: 73,
}

export const orderTotal = (order) => order.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
