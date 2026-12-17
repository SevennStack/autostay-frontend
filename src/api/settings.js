import http from './http'
import * as mock from './mocks/settings'

// Las reglas ya viven en system_configuration, pero el backend todavía no las publica para
// editarlas. Mientras SETTINGS_CONNECTED sea false se usan los valores sembrados.
// Contrato en docs/contrato-api-reglas.md
export const SETTINGS_CONNECTED = false
const useMocks = !SETTINGS_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

// [{ key, value }] con los valores vigentes
export async function getSettings() {
  if (useMocks) return mock.getSettings()
  const { data } = await http.get('/api/admin/settings')
  return data
}

// Solo las claves que cambiaron: { pricing_grace_period_minutes: 10, … }. 400 invalid_setting_value
export async function updateSettings(values) {
  if (useMocks) return mock.updateSettings(values)
  const { data } = await http.put('/api/admin/settings', values)
  return data
}
