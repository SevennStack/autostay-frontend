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

// Respaldo para resaltar en pantalla si el servidor no manda stay.shiftAlert.
// El umbral oficial es shift_alert_minutes en system_configuration (V18).
export const ALERT_BEFORE_MINUTES = 15
