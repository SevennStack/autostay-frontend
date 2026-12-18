import { useLiveSocket } from './useLiveSocket'

/**
 * Canal en tiempo real de la cola de limpieza (WebSocket /ws/housekeeping).
 * onChange({ assignedHousekeeperId }) se llama al conectarse y en cada cambio.
 */
export function useHousekeepingSocket(onChange) {
  return useLiveSocket('/ws/housekeeping', 'cleaning-changed', (data) =>
    onChange({ assignedHousekeeperId: data?.assignedHousekeeperId ?? null }),
  )
}
