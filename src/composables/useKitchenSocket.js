import { useLiveSocket } from './useLiveSocket'

/**
 * Canal en tiempo real de pedidos (WebSocket /ws/kitchen), para cocina y recepción.
 * onChange({ orderId, status }) se llama al conectarse (con nulos) y en cada cambio.
 */
export function useKitchenSocket(onChange, options) {
  return useLiveSocket('/ws/kitchen', 'orders-changed', (data) =>
    onChange({ orderId: data?.orderId ?? null, status: data?.status ?? null }),
    options,
  )
}
