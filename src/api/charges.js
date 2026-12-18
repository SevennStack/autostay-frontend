import http, { cleanParams } from './http'
import * as mock from './mocks/charges'
import { getSettings } from './settings'

// El backend ya anula pagos (POST /api/payments/{id}/void), pero todavía no publica el
// listado de cobros ni su detalle. Mientras CHARGES_CONNECTED sea false todo usa datos
// simulados, para no anular pagos con id de ejemplo. Contrato en docs/contrato-api-cobros.md
export const CHARGES_CONNECTED = true
const useMocks = !CHARGES_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

// Recepción: cobros de su caja abierta. Gerencia: los de la sucursal. { status, from, to, page, size }
export async function getCharges(params = {}) {
  if (useMocks) return mock.getCharges(params)
  const { data } = await http.get('/api/charges', { params: cleanParams(params) })
  return data
}

// Comprobante completo para reimprimir (misma forma que el de la salida)
export async function getCharge(id) {
  if (useMocks) return mock.getCharge(id)
  const [{ data: c }, settings] = await Promise.all([http.get(`/api/charges/${id}`), getSettings()])
  const value = (key) => Number(settings.find((x) => x.key === key)?.value)
  // El detalle no trae turno, entrada ni líneas de consumo: se completan para el comprobante
  return {
    ...c,
    stayShiftName: c.stayShiftName ?? 'la estancia',
    checkInAt: c.checkInAt ?? null,
    calculatedAt: c.chargedAt,
    plate: c.plate ?? null,
    anonymousCode: c.anonymousCode ?? null,
    graceMinutes: value('pricing_grace_period_minutes'),
    intervalMinutes: value('pricing_overtime_interval_minutes'),
    overtimeHourlyRate: c.overtimeHourlyRate ?? null,
    consumptionLines: c.consumptionLines ?? [],
    visitsThisMonth: c.visitCount ?? null,
    payments: c.payments.map((p) => ({
      ...p,
      amount: Number(p.amount),
      isCash: p.method === 'Efectivo' || p.method === 'CASH',
      receivedAmount: Number(p.amount),
      change: 0,
      reference: p.reference ?? null,
    })),
  }
}

/**
 * Anula un pago sin borrarlo (RN-08). Solo mientras su caja siga abierta; si está cerrada,
 * gerencia debe reabrirla primero. Responde el pago anulado y el saldo pendiente del cobro.
 */
export async function voidPayment(paymentId) {
  if (useMocks) return mock.voidPayment(paymentId)
  const { data } = await http.post(`/api/payments/${paymentId}/void`)
  return data
}
