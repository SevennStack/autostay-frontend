import http, { cleanParams } from './http'
import * as mock from './mocks/audit'

// El backend todavía no publica la bitácora (HU-CORE-03), aunque la tabla audit_log y sus
// triggers ya existen (V15). Mientras AUDIT_CONNECTED sea false se usan datos simulados.
// Contrato en docs/contrato-api-bitacora.md
export const AUDIT_CONNECTED = false
const useMocks = !AUDIT_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

/**
 * Registros de auditoría, del más reciente al más antiguo.
 * { tableName, operation, from, to, recordId, page, size }
 */
export async function getAuditLog(params = {}) {
  if (useMocks) return mock.getAuditLog(params)
  const { data } = await http.get('/api/audit-log', { params: cleanParams(params) })
  return data
}
