import http from './http'
import * as mock from './mocks/settings'

// La configuración vive en system_configuration y el backend la publica, la guarda y permite
// administrar las reglas en /api/admin/settings (solo Administrador). Mientras SETTINGS_CONNECTED
// sea false se usan los valores sembrados. Contrato en docs/contrato-api-reglas.md
export const SETTINGS_CONNECTED = true
const useMocks = !SETTINGS_CONNECTED || import.meta.env.VITE_USE_MOCKS === 'true'

// Todas las reglas, activas e inactivas, en el orden de la pantalla:
// [{ key, value, description, name, group, unit, min, max, reference, active, system }]
// description y reference pueden ser null. system es true en las reglas que el sistema lee
export async function getSettings() {
  if (useMocks) return mock.getSettings()
  const { data } = await http.get('/api/admin/settings')
  return data
}

// Solo las claves que cambiaron: { pricing_grace_period_minutes: 10, … }. Devuelve la lista completa
// actualizada. 400 invalid_setting_value si un valor no cumple el rango de su regla,
// 400 unknown_setting si la clave no existe o la regla está desactivada
export async function updateSettings(values) {
  if (useMocks) return mock.updateSettings(values)
  const { data } = await http.put('/api/admin/settings', values)
  return data
}

// Regla nueva: { key, name, description, group, unit, min, max, value }. Devuelve la regla creada.
// 409 setting_already_exists, 400 invalid_setting_range, 400 invalid_setting_value
export async function createSetting(rule) {
  if (useMocks) return mock.createSetting(rule)
  const { data } = await http.post('/api/admin/settings', rule)
  return data
}

// Reemplaza { name, description, group, unit, min, max }; el valor no cambia. En las reglas del sistema
// solo cambian name y description (409 setting_protected si se intenta otra cosa). 404 setting_not_found
export async function updateSetting(key, details) {
  if (useMocks) return mock.updateSetting(key, details)
  const { data } = await http.put(`/api/admin/settings/${key}`, details)
  return data
}

// Las reglas no se borran: se desactivan y se pueden reactivar. 409 setting_protected al desactivar
// una regla del sistema
export async function setSettingActive(key, active) {
  if (useMocks) return mock.setSettingActive(key, active)
  const { data } = await http.patch(`/api/admin/settings/${key}/active`, { active })
  return data
}
