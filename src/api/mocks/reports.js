import { delay } from './paging'

// Datos ficticios con la forma de los reportes. Escalan con el número de días del rango
// para que el filtro de fechas se note en la vista previa.
const BRANCHES = ['Sucursal Central', 'Sucursal Norte', 'Sucursal Sur']
const TYPES = ['Estándar', 'Jacuzzi', 'Suite']

function days({ from, to }) {
  if (!from || !to) return 30
  return Math.max(1, Math.round((new Date(to) - new Date(from)) / 86_400_000) + 1)
}

// En la vista previa cada sucursal real se muestra con uno de los nombres de ejemplo
function branchOf(filters) {
  return filters.branchId ? BRANCHES[(Number(filters.branchId) - 1) % BRANCHES.length] : null
}

function pickBranches(filters) {
  const name = branchOf(filters)
  return name ? [name] : BRANCHES
}

const round = (value) => Math.round(value * 100) / 100

const builders = {
  occupancy(filters) {
    const d = days(filters)
    const rows = []
    pickBranches(filters).forEach((branchName, b) => {
      TYPES.forEach((roomType, t) => {
        const rooms = [4, 4, 2][t]
        const availableHours = rooms * 24 * d
        const percentage = [62, 71, 48][t] - b * 6
        rows.push({ branchName, roomType, soldHours: Math.round((availableHours * percentage) / 100), availableHours, occupancyPercentage: percentage })
      })
    })
    return { rows }
  },

  revenue(filters) {
    const d = days(filters)
    const factor = filters.branchId ? 1 : 2.6
    return {
      byStaffShift: [
        { staffShift: 'Mañana', amount: round(2150 * d * factor) },
        { staffShift: 'Tarde', amount: round(3480 * d * factor) },
        { staffShift: 'Noche', amount: round(4920 * d * factor) },
      ],
      byBranch: pickBranches(filters).map((branchName, i) => ({ branchName, amount: round([10550, 8120, 6730][i] * d) })),
      byPaymentMethod: [
        { method: 'Efectivo', amount: round(5800 * d * factor) },
        { method: 'Tarjeta', amount: round(3900 * d * factor) },
        { method: 'Transferencia', amount: round(850 * d * factor) },
      ],
    }
  },

  rotation(filters) {
    const d = days(filters)
    return {
      rows: pickBranches(filters).flatMap((branchName, b) =>
        TYPES.map((roomType, t) => {
          const rooms = [4, 4, 2][t]
          const perDay = [3.4, 2.6, 1.9][t] - b * 0.3
          return { branchName, roomType, rooms, stays: Math.round(rooms * perDay * d), staysPerRoomPerDay: round(perDay) }
        }),
      ),
    }
  },

  'peak-hours'() {
    // check-ins por día de la semana (1 = lunes) y franja de dos horas
    const base = [1, 0, 0, 0, 0, 1, 2, 3, 4, 5, 7, 6]
    const weekend = [1.0, 1.0, 1.0, 1.1, 1.6, 2.1, 2.3]
    const cells = []
    for (let day = 1; day <= 7; day++) {
      base.forEach((value, slot) => cells.push({ dayOfWeek: day, startHour: slot * 2, checkIns: Math.round(value * 4 * weekend[day - 1]) }))
    }
    return { cells }
  },

  'cleaning-times'() {
    return {
      byHousekeeper: [
        { housekeeperName: 'Rosa P.', tasks: 132, averageMinutes: 21.4 },
        { housekeeperName: 'María G.', tasks: 118, averageMinutes: 24.9 },
        { housekeeperName: 'Lucía T.', tasks: 97, averageMinutes: 27.3 },
      ],
      byRoomType: [
        { roomType: 'Estándar', tasks: 168, averageMinutes: 19.8 },
        { roomType: 'Jacuzzi', tasks: 121, averageMinutes: 26.5 },
        { roomType: 'Suite', tasks: 58, averageMinutes: 33.1 },
      ],
    }
  },

  consumption(filters) {
    const d = days(filters)
    const top = [
      ['Cerveza nacional', 20, 9.2],
      ['Agua pura 600 ml', 10, 7.5],
      ['Nachos con queso', 45, 3.1],
      ['Club sándwich', 55, 2.4],
      ['Gaseosa lata', 12, 2.2],
      ['Alitas BBQ', 65, 1.7],
      ['Kit de aseo', 25, 1.1],
    ]
    return {
      topProducts: top.map(([productName, price, perDay]) => {
        const quantity = Math.round(perDay * d * (filters.branchId ? 1 : 2.5))
        return { productName, quantity, amount: quantity * price }
      }),
      stockAlerts: [
        { branchName: 'Sucursal Central', productName: 'Alitas BBQ', stock: 4, minimumStock: 6 },
        { branchName: 'Sucursal Norte', productName: 'Vino tinto copa', stock: 2, minimumStock: 6 },
      ].filter((a) => !filters.branchId || a.branchName === branchOf(filters)),
    }
  },
}

export function getReport(name, filters = {}) {
  return delay({ filters, generatedAt: new Date().toISOString(), ...builders[name](filters) }, 350)
}

export function getRankings(filters = {}) {
  const d = days(filters)
  return delay({
    topRooms: [
      ['204', 'Suite', 'Sucursal Central', 1890],
      ['201', 'Suite', 'Sucursal Central', 1710],
      ['S02', 'Suite', 'Sucursal Norte', 1650],
      ['107', 'Jacuzzi', 'Sucursal Central', 1420],
      ['J04', 'Jacuzzi', 'Sucursal Sur', 1385],
    ]
      .filter((r) => !filters.branchId || r[2] === branchOf(filters))
      .map(([roomNumber, roomType, branchName, perDay]) => ({ roomNumber, roomType, branchName, revenue: perDay * d })),
    topHours: [
      { label: 'Sábado 22:00 a 00:00', checkIns: 18 * Math.ceil(d / 7) },
      { label: 'Viernes 22:00 a 00:00', checkIns: 16 * Math.ceil(d / 7) },
      { label: 'Sábado 20:00 a 22:00', checkIns: 15 * Math.ceil(d / 7) },
      { label: 'Domingo 22:00 a 00:00', checkIns: 13 * Math.ceil(d / 7) },
      { label: 'Viernes 20:00 a 22:00', checkIns: 12 * Math.ceil(d / 7) },
    ],
    topCashiers: [
      { cashierName: 'Recepción 2', closings: 21, accumulatedDifference: 0 },
      { cashierName: 'Recepción 5', closings: 18, accumulatedDifference: 10 },
      { cashierName: 'Recepción 1', closings: 22, accumulatedDifference: 35 },
      { cashierName: 'Recepción 4', closings: 19, accumulatedDifference: 60 },
      { cashierName: 'Recepción 3', closings: 20, accumulatedDifference: 115 },
    ],
  })
}
