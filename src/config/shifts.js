// Turnos del personal (staff_shift). El backend usa el código; las pantallas, el nombre en español.
export const SHIFT_LABELS = { MORNING: 'Mañana', AFTERNOON: 'Tarde', NIGHT: 'Noche' }

export const shiftLabel = (code) => SHIFT_LABELS[code] ?? code

// '06:00:00' → '06:00'
export const shortTime = (time) => (time ? time.slice(0, 5) : '')

// 'Mañana · 06:00–14:00'
export const shiftSummary = (shift) =>
  shift ? `${shiftLabel(shift.name)} · ${shortTime(shift.startTime)}–${shortTime(shift.endTime)}` : ''
