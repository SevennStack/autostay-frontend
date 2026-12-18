import { apiError, delay } from './paging'

// Las siete reglas que lee el sistema, con los mismos valores y datos que siembran V13, V16, V18 y V26
const SYSTEM = [
  ['pricing_grace_period_minutes', 10, 'Tolerancia al vencer el turno', 'Tiempo extra', 'min', 1, 60, 'RN-02',
    'Minutos después del fin del turno en los que todavía no se cobra tiempo extra.'],
  ['pricing_overtime_interval_minutes', 15, 'Fracción de cobro', 'Tiempo extra', 'min', 1, 60, 'RN-02',
    'Pasada la tolerancia, el excedente se cobra en fracciones de este tamaño, redondeando hacia arriba.'],
  ['reservation_deposit_percentage', 30, 'Anticipo', 'Reservas', '%', 0, 100, 'RN-04',
    'Porcentaje del monto estimado que se cobra al reservar.'],
  ['reservation_no_show_grace_period_minutes', 20, 'Espera antes de liberar', 'Reservas', 'min', 1, 240, 'RN-04',
    'Si el cliente no llega en estos minutos después de la hora pactada, la reserva se cancela y el anticipo se retiene.'],
  ['monthly_visit_discount_min_visits', 5, 'Visita desde la que aplica', 'Clientes frecuentes', 'visita', 1, 100, 'RN-07',
    'Número de visita en el mismo mes a partir del cual el cliente recibe el descuento.'],
  ['monthly_visit_discount_percentage', 10, 'Descuento', 'Clientes frecuentes', '%', 0, 100, 'RN-07',
    'Se aplica sobre el turno y el tiempo extra; los consumos no tienen descuento.'],
  ['shift_alert_minutes', 15, 'Aviso de turno por vencer', 'Tablero', 'min', 1, 120, 'Módulo 3',
    'Minutos antes del fin del turno en que la habitación se marca en el tablero.'],
]

const rules = SYSTEM.map(([key, value, name, group, unit, min, max, reference, description]) => ({
  key, value, description, name, group, unit, min, max, reference, active: true, system: true,
}))

const MAX_BOUND = 1_000_000
const isInteger = (value) => value !== null && value !== '' && Number.isInteger(Number(value))
const text = (value, max) => typeof value === 'string' && value.trim() !== '' && value.trim().length <= max

const find = (key) => rules.find((r) => r.key === key)
const snapshot = () => structuredClone(rules)

export const getSettings = () => delay(snapshot())

export function updateSettings(changes) {
  const entries = Object.entries(changes)
  if (!entries.length) return apiError(400, 'invalid_request')
  for (const [key] of entries) {
    if (!find(key)?.active) return apiError(400, 'unknown_setting')
  }
  for (const [key, value] of entries) {
    const rule = find(key)
    if (!isInteger(value) || Number(value) < rule.min || Number(value) > rule.max) {
      return apiError(400, 'invalid_setting_value')
    }
  }
  entries.forEach(([key, value]) => (find(key).value = Number(value)))
  return getSettings()
}

function checkDetails({ name, description, group, unit, min, max }) {
  if (!text(name, 100) || !text(group, 60) || !text(unit, 20) || (description && description.trim().length > 255)) {
    return 'invalid_request'
  }
  const inBounds = (n) => isInteger(n) && Number(n) >= 0 && Number(n) <= MAX_BOUND
  if (!inBounds(min) || !inBounds(max) || Number(min) > Number(max)) return 'invalid_setting_range'
  return null
}

export function createSetting(input) {
  if (!/^[a-z][a-z0-9_]{2,99}$/.test(input.key ?? '')) return apiError(400, 'invalid_request')
  const invalid = checkDetails(input)
  if (invalid) return apiError(400, invalid)
  if (!isInteger(input.value) || Number(input.value) < Number(input.min) || Number(input.value) > Number(input.max)) {
    return apiError(400, 'invalid_setting_value')
  }
  if (find(input.key)) return apiError(409, 'setting_already_exists')
  const rule = {
    key: input.key,
    value: Number(input.value),
    description: input.description?.trim() || null,
    name: input.name.trim(),
    group: input.group.trim(),
    unit: input.unit.trim(),
    min: Number(input.min),
    max: Number(input.max),
    reference: null,
    active: true,
    system: false,
  }
  rules.push(rule)
  return delay(structuredClone(rule))
}

export function updateSetting(key, details) {
  const invalid = checkDetails(details)
  if (invalid) return apiError(400, invalid)
  const rule = find(key)
  if (!rule) return apiError(404, 'setting_not_found')
  if (rule.system) {
    const same = details.group.trim() === rule.group && details.unit.trim() === rule.unit
      && Number(details.min) === rule.min && Number(details.max) === rule.max
    if (!same) return apiError(409, 'setting_protected')
  } else if (rule.value < Number(details.min) || rule.value > Number(details.max)) {
    return apiError(400, 'invalid_setting_value')
  }
  Object.assign(rule, {
    name: details.name.trim(),
    description: details.description?.trim() || null,
    group: details.group.trim(),
    unit: details.unit.trim(),
    min: Number(details.min),
    max: Number(details.max),
  })
  return delay(structuredClone(rule))
}

export function setSettingActive(key, active) {
  const rule = find(key)
  if (!rule) return apiError(404, 'setting_not_found')
  if (rule.system && !active) return apiError(409, 'setting_protected')
  rule.active = active
  return delay(structuredClone(rule))
}
