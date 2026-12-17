const MINUTE = 60_000

// 95 → "1 h 35 min", 8 → "8 min"
export function formatMinutes(totalMinutes) {
  const minutes = Math.max(0, Math.floor(totalMinutes))
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest} min`
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

export function minutesUntil(isoDate, now = Date.now()) {
  return (new Date(isoDate).getTime() - now) / MINUTE
}

export function minutesSince(isoDate, now = Date.now()) {
  return (now - new Date(isoDate).getTime()) / MINUTE
}

export function formatClock(isoDate) {
  return new Date(isoDate).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit', hour12: false })
}

// Fecha local sin zona, como la espera el backend: "2026-12-16T21:30:00"
export function toLocalIso(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  )
}

/**
 * Hora de salida prevista de un turno que empieza en `start`.
 * Turnos de duración fija suman los minutos; el turno con horario (noche)
 * termina a su hora de cierre del día siguiente, o del mismo día si ya pasó la medianoche.
 */
export function expectedCheckOut(shift, start) {
  if (shift.durationMinutes) return new Date(start.getTime() + shift.durationMinutes * MINUTE)
  const [hours, minutes] = shift.endTime.split(':').map(Number)
  const end = new Date(start)
  end.setHours(hours, minutes, 0, 0)
  if (end <= start) end.setDate(end.getDate() + 1)
  return end
}
