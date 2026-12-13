// Estados de habitación tal como los guarda el backend (tabla room.status)
export const ROOM_STATUS = {
  AVAILABLE: { label: 'Libre', color: 'var(--estado-libre)' },
  RESERVED: { label: 'Reservada', color: 'var(--estado-reservada)' },
  OCCUPIED: { label: 'Ocupada', color: 'var(--estado-ocupada)' },
  CLEANING: { label: 'En limpieza', color: 'var(--estado-limpieza)' },
  MAINTENANCE: { label: 'Mantenimiento', color: 'var(--estado-mantenimiento)' },
}

export const STATUS_ORDER = ['AVAILABLE', 'RESERVED', 'OCCUPIED', 'CLEANING', 'MAINTENANCE']

export const SHIFT_LABELS = {
  '3H': '3 horas',
  '6H': '6 horas',
  '12H': '12 horas',
  NIGHT: 'Noche',
}

// Solo para resaltar en pantalla; el cobro lo calcula el backend
export const ALERT_BEFORE_MINUTES = 15
