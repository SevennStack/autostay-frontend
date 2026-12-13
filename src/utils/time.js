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
