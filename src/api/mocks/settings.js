import { apiError, delay } from './paging'

// Mismos valores que siembran V13, V16 y V18
const values = {
  pricing_grace_period_minutes: 10,
  pricing_overtime_interval_minutes: 15,
  reservation_deposit_percentage: 30,
  reservation_no_show_grace_period_minutes: 20,
  monthly_visit_discount_min_visits: 5,
  monthly_visit_discount_percentage: 10,
  shift_alert_minutes: 15,
}

export const getSettings = () => delay(Object.entries(values).map(([key, value]) => ({ key, value })))

export function updateSettings(changes) {
  for (const [key, value] of Object.entries(changes)) {
    if (!(key in values) || !Number.isFinite(Number(value)) || Number(value) < 0) {
      return apiError(400, 'invalid_setting_value')
    }
  }
  Object.assign(values, changes)
  return getSettings()
}
