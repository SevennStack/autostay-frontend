import { ALERT_BEFORE_MINUTES } from '@/config/rooms'
import { formatClock, formatMinutes, minutesSince, minutesUntil } from './time'

/**
 * Texto de tiempo de una habitación y su nivel de urgencia:
 * 'normal', 'warn' (por vencer) o 'danger' (vencido).
 */
export function roomTiming(room, now) {
  switch (room.status) {
    case 'OCCUPIED': {
      if (!room.stay?.expectedCheckOutAt) return { text: 'Sin hora de salida', tone: 'normal' }
      const left = minutesUntil(room.stay.expectedCheckOutAt, now)
      if (left < 0) return { text: `Tiempo extra +${formatMinutes(-left)}`, tone: 'danger', urgency: left }
      return {
        text: `Quedan ${formatMinutes(left)}`,
        tone: left <= ALERT_BEFORE_MINUTES ? 'warn' : 'normal',
        urgency: left,
      }
    }
    case 'RESERVED': {
      if (!room.reservation?.expiresAt) return { text: 'Reservada', tone: 'normal' }
      const left = minutesUntil(room.reservation.expiresAt, now)
      if (left < 0) return { text: 'Reserva vencida', tone: 'danger', urgency: left }
      return {
        text: `Llega ${formatClock(room.reservation.expectedArrivalAt)}, expira en ${formatMinutes(left)}`,
        tone: left <= ALERT_BEFORE_MINUTES ? 'warn' : 'normal',
        urgency: left,
      }
    }
    case 'CLEANING':
      return { text: `En limpieza hace ${formatMinutes(minutesSince(room.statusSince, now))}`, tone: 'normal' }
    case 'MAINTENANCE':
      return { text: `Desde las ${formatClock(room.statusSince)}`, tone: 'normal' }
    default:
      return { text: `Libre hace ${formatMinutes(minutesSince(room.statusSince, now))}`, tone: 'normal' }
  }
}
