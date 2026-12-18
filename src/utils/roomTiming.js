import { ALERT_BEFORE_MINUTES } from '@/config/rooms'
import { formatClock, formatMinutes, minutesSince, minutesUntil } from './time'

// Alerta de turno que calcula el servidor con shift_alert_minutes (vista v_room_board)
const SERVER_TONES = { ON_TIME: 'normal', EXPIRING_SOON: 'warn', EXPIRED: 'danger' }

/**
 * Texto de tiempo de una habitación y su nivel de urgencia:
 * 'normal', 'warn' (por vencer) o 'danger' (vencido).
 * Si el servidor manda shiftAlert se usa esa; si no, el umbral local de respaldo.
 */
export function roomTiming(room, now) {
  switch (room.status) {
    case 'OCCUPIED': {
      if (!room.stay?.expectedCheckOutAt) return { text: 'Sin hora de salida', tone: 'normal' }
      const left = minutesUntil(room.stay.expectedCheckOutAt, now)
      const serverTone = SERVER_TONES[room.stay.shiftAlert]
      if (left < 0) return { text: `Tiempo extra +${formatMinutes(-left)}`, tone: 'danger', urgency: left }
      return {
        text: `Quedan ${formatMinutes(left)}`,
        tone: serverTone ?? (left <= ALERT_BEFORE_MINUTES ? 'warn' : 'normal'),
        urgency: left,
      }
    }
    case 'RESERVED': {
      if (!room.reservation?.expectedArrivalAt) return { text: 'Reservada', tone: 'normal' }
      if (!room.reservation.expiresAt) {
        return { text: `Llega a las ${formatClock(room.reservation.expectedArrivalAt)}`, tone: 'normal' }
      }
      const left = minutesUntil(room.reservation.expiresAt, now)
      if (left < 0) return { text: 'Reserva vencida', tone: 'danger', urgency: left }
      return {
        text: `Llega ${formatClock(room.reservation.expectedArrivalAt)}, expira en ${formatMinutes(left)}`,
        tone: left <= ALERT_BEFORE_MINUTES ? 'warn' : 'normal',
        urgency: left,
      }
    }
    case 'CLEANING': {
      const since = room.cleaning?.startedAt ?? room.statusSince
      return { text: `En limpieza hace ${formatMinutes(minutesSince(since, now))}`, tone: 'normal' }
    }
    case 'MAINTENANCE':
      return { text: `Desde las ${formatClock(room.statusSince)}`, tone: 'normal' }
    default:
      return { text: `Libre hace ${formatMinutes(minutesSince(room.statusSince, now))}`, tone: 'normal' }
  }
}
