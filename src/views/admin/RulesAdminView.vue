<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { SETTINGS_CONNECTED, getSettings, updateSettings } from '@/api/settings'
import { errorCode } from '@/api/http'

// Reglas que el enunciado exige leer de la base y no del código, agrupadas por regla de negocio
const GROUPS = [
  {
    title: 'Tiempo extra',
    rule: 'RN-02',
    fields: [
      { key: 'pricing_grace_period_minutes', label: 'Tolerancia al vencer el turno', unit: 'min', min: 0, max: 60,
        help: 'Minutos después del fin del turno en los que todavía no se cobra tiempo extra.' },
      { key: 'pricing_overtime_interval_minutes', label: 'Fracción de cobro', unit: 'min', min: 1, max: 60,
        help: 'Pasada la tolerancia, el excedente se cobra en fracciones de este tamaño, redondeando hacia arriba.' },
    ],
  },
  {
    title: 'Reservas',
    rule: 'RN-04',
    fields: [
      { key: 'reservation_deposit_percentage', label: 'Anticipo', unit: '%', min: 0, max: 100,
        help: 'Porcentaje del monto estimado que se cobra al reservar.' },
      { key: 'reservation_no_show_grace_period_minutes', label: 'Espera antes de liberar', unit: 'min', min: 1, max: 240,
        help: 'Si el cliente no llega en estos minutos después de la hora pactada, la reserva se cancela y el anticipo se retiene.' },
    ],
  },
  {
    title: 'Clientes frecuentes',
    rule: 'RN-07',
    fields: [
      { key: 'monthly_visit_discount_min_visits', label: 'Visita desde la que aplica', unit: 'visita', min: 1, max: 100,
        help: 'Número de visita en el mismo mes a partir del cual el cliente recibe el descuento.' },
      { key: 'monthly_visit_discount_percentage', label: 'Descuento', unit: '%', min: 0, max: 100,
        help: 'Se aplica sobre el turno y el tiempo extra; los consumos no tienen descuento.' },
    ],
  },
  {
    title: 'Tablero',
    rule: 'Módulo 3',
    fields: [
      { key: 'shift_alert_minutes', label: 'Aviso de turno por vencer', unit: 'min', min: 1, max: 120,
        help: 'Minutos antes del fin del turno en que la habitación se marca en el tablero.' },
    ],
  },
]

const original = ref({})
const form = reactive({})
const errors = reactive({})
const loading = ref(true)
const saving = ref(false)
const message = ref({ type: '', text: '' })

const changed = computed(() =>
  Object.fromEntries(
    Object.entries(form).filter(([key, value]) => String(value) !== String(original.value[key])),
  ),
)

async function load() {
  loading.value = true
  try {
    const list = await getSettings()
    original.value = Object.fromEntries(list.map((s) => [s.key, s.value]))
    Object.assign(form, original.value)
  } catch (e) {
    message.value = { type: 'error', text: `No se pudieron cargar las reglas (${errorCode(e)}).` }
  } finally {
    loading.value = false
  }
}

onMounted(load)

function validate() {
  let ok = true
  for (const field of GROUPS.flatMap((g) => g.fields)) {
    const value = Number(form[field.key])
    const valid = form[field.key] !== '' && Number.isInteger(value) && value >= field.min && value <= field.max
    errors[field.key] = valid ? '' : `Entero entre ${field.min} y ${field.max}.`
    ok &&= valid
  }
  return ok
}

async function save() {
  message.value = { type: '', text: '' }
  if (!validate() || !Object.keys(changed.value).length) return
  saving.value = true
  try {
    const payload = Object.fromEntries(Object.entries(changed.value).map(([k, v]) => [k, Number(v)]))
    const list = await updateSettings(payload)
    original.value = Object.fromEntries(list.map((s) => [s.key, s.value]))
    Object.assign(form, original.value)
    message.value = { type: 'ok', text: 'Reglas guardadas. Aplican a las operaciones que se registren desde ahora.' }
  } catch (e) {
    const code = errorCode(e)
    message.value = {
      type: 'error',
      text: code === 'invalid_setting_value' ? 'El servidor rechazó algún valor. Revisa los rangos.' : `No se pudieron guardar (${code}).`,
    }
  } finally {
    saving.value = false
  }
}

function reset() {
  Object.assign(form, original.value)
  Object.keys(errors).forEach((key) => (errors[key] = ''))
}
</script>

<template>
  <section class="page rules">
    <header class="page-head">
      <div>
        <h1>Reglas de operación</h1>
        <p class="page-sub">Tiempos y porcentajes que usa el sistema. Se guardan en la base, no en el código.</p>
      </div>
    </header>

    <p v-if="!SETTINGS_CONNECTED" class="notice notice-warn">
      Vista previa: muestra los valores sembrados en la base, pero el backend todavía no permite editarlos, así que los
      cambios no se guardan.
    </p>

    <p v-if="loading" class="empty-state">Cargando reglas…</p>

    <form v-else class="groups" novalidate @submit.prevent="save">
      <section v-for="group in GROUPS" :key="group.title" class="panel group">
        <h2>{{ group.title }} <small>{{ group.rule }}</small></h2>
        <div v-for="field in group.fields" :key="field.key" class="setting">
          <div class="text">
            <label :for="field.key">{{ field.label }}</label>
            <p>{{ field.help }}</p>
          </div>
          <div class="value">
            <input
              :id="field.key"
              v-model="form[field.key]"
              class="input"
              type="number"
              step="1"
              :min="field.min"
              :max="field.max"
              inputmode="numeric"
              :aria-invalid="Boolean(errors[field.key])"
            />
            <span class="unit">{{ field.unit }}</span>
            <span v-if="errors[field.key]" class="field-error">{{ errors[field.key] }}</span>
          </div>
        </div>
      </section>

      <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
        {{ message.text }}
      </p>

      <div class="form-actions">
        <button type="button" class="btn btn-secondary" :disabled="!Object.keys(changed).length" @click="reset">
          Descartar cambios
        </button>
        <button type="submit" class="btn btn-primary" :disabled="saving || !Object.keys(changed).length">
          {{ saving ? 'Guardando…' : 'Guardar reglas' }}
        </button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.rules {
  max-width: 820px;
}

.groups {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.group {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.group h2 {
  font-size: 18px;
}

.group h2 small {
  margin-left: 6px;
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 600;
}

.setting {
  display: grid;
  grid-template-columns: 1fr 200px;
  gap: 16px;
  align-items: start;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}

.text label {
  font-weight: 700;
}

.text p {
  margin: 4px 0 0;
  color: var(--ink-2);
  font-size: 14px;
}

.value {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 8px;
}

.value .input {
  height: 44px;
  text-align: right;
}

.unit {
  min-width: 42px;
  color: var(--ink-2);
  font-size: 14px;
}

.value .field-error {
  grid-column: 1 / -1;
}

@media (max-width: 640px) {
  .setting {
    grid-template-columns: 1fr;
  }
}
</style>
