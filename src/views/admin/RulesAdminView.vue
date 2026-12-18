<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import RuleFormDialog from '@/components/admin/RuleFormDialog.vue'
import { SETTINGS_CONNECTED, getSettings, setSettingActive, updateSettings } from '@/api/settings'
import { errorCode } from '@/api/http'

// Todo sale de la API: grupo, nombre, unidad, rango y descripción de cada regla. Las que el sistema lee
// (system) se pueden editar pero no desactivar; las demás se crean, editan y desactivan desde aquí.
const rules = ref([])
const original = ref({}) // valor guardado de cada regla, por clave
const form = reactive({}) // valor que se está escribiendo, por clave (solo reglas activas)
const errors = reactive({})
const loading = ref(true)
const saving = ref(false)
const message = ref({ type: '', text: '' })

const formOpen = ref(false)
const editing = ref(null)

const activeRules = computed(() => rules.value.filter((r) => r.active))
const inactiveRules = computed(() => rules.value.filter((r) => !r.active))

// Grupos en el orden en que aparecen sus reglas; la etiqueta (RN-02…) es la de la primera que la tenga
const groups = computed(() => {
  const byTitle = new Map()
  for (const rule of activeRules.value) {
    if (!byTitle.has(rule.group)) byTitle.set(rule.group, { title: rule.group, reference: null, rules: [] })
    const group = byTitle.get(rule.group)
    group.reference ??= rule.reference
    group.rules.push(rule)
  }
  return [...byTitle.values()]
})

const groupNames = computed(() => [...new Set(rules.value.map((r) => r.group))])

const changed = computed(() =>
  Object.fromEntries(
    Object.entries(form).filter(([key, value]) => String(value) !== String(original.value[key])),
  ),
)

// Pone al día la lista sin perder lo que el usuario escribió en otras reglas y todavía no guardó
function applyRules(list) {
  const previous = original.value
  const next = Object.fromEntries(list.map((r) => [r.key, r.value]))
  const activeKeys = new Set(list.filter((r) => r.active).map((r) => r.key))
  for (const key of Object.keys(form)) {
    if (!activeKeys.has(key)) delete form[key]
  }
  for (const key of activeKeys) {
    const untouched = !(key in form) || String(form[key]) === String(previous[key])
    if (untouched) form[key] = next[key]
  }
  original.value = next
  rules.value = list
}

async function load() {
  loading.value = true
  try {
    applyRules(await getSettings())
  } catch (e) {
    message.value = { type: 'error', text: `No se pudo cargar la configuración (${errorCode(e)}).` }
  } finally {
    loading.value = false
  }
}

onMounted(load)

function validate() {
  let ok = true
  for (const rule of activeRules.value) {
    const value = Number(form[rule.key])
    const valid = form[rule.key] !== '' && Number.isInteger(value) && value >= rule.min && value <= rule.max
    errors[rule.key] = valid ? '' : `Entero entre ${rule.min} y ${rule.max}.`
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
    applyRules(await updateSettings(payload))
    message.value = { type: 'ok', text: 'Configuración guardada. Los nuevos valores se usan desde este momento.' }
  } catch (e) {
    const code = errorCode(e)
    message.value = {
      type: 'error',
      text: code === 'invalid_setting_value' ? 'El servidor rechazó algún valor. Revisa los rangos.' : `No se pudo guardar la configuración (${code}).`,
    }
  } finally {
    saving.value = false
  }
}

function reset() {
  Object.assign(form, original.value)
  Object.keys(errors).forEach((key) => (errors[key] = ''))
}

function openForm(rule = null) {
  editing.value = rule
  formOpen.value = true
}

async function onSaved(rule, wasEdit) {
  formOpen.value = false
  message.value = { type: 'ok', text: wasEdit ? `Se actualizó ${rule.name}.` : `Se agregó ${rule.name}.` }
  try {
    applyRules(await getSettings())
  } catch (e) {
    message.value = { type: 'error', text: `Se guardó, pero no se pudo recargar la lista (${errorCode(e)}).` }
  }
}

async function toggle(rule) {
  try {
    await setSettingActive(rule.key, !rule.active)
    message.value = {
      type: 'ok',
      text: rule.active ? `Se desactivó ${rule.name}. Puedes reactivarla en "Desactivadas".` : `Se reactivó ${rule.name}.`,
    }
    applyRules(await getSettings())
  } catch (e) {
    const code = errorCode(e)
    message.value = {
      type: 'error',
      text: code === 'setting_protected' ? 'Esta regla la usa el sistema y no se puede desactivar.' : `No se pudo cambiar el estado (${code}).`,
    }
  }
}
</script>

<template>
  <section class="page rules">
    <header class="page-head">
      <div>
        <h1>Configuración</h1>
        <p class="page-sub">Tiempos y porcentajes que usa el sistema.</p>
      </div>
      <button type="button" class="btn btn-primary" :disabled="loading" @click="openForm()">Nueva regla</button>
    </header>

    <p v-if="!SETTINGS_CONNECTED" class="notice notice-warn">
      Vista previa: muestra los valores sembrados en la base, pero el backend todavía no permite editarlos, así que los
      cambios no se guardan.
    </p>

    <p v-if="loading" class="empty-state">Cargando configuración…</p>

    <form v-else class="groups" novalidate @submit.prevent="save">
      <section v-for="group in groups" :key="group.title" class="panel group">
        <h2>{{ group.title }} <small v-if="group.reference">{{ group.reference }}</small></h2>
        <div v-for="rule in group.rules" :key="rule.key" class="setting">
          <div class="text">
            <label :for="rule.key">{{ rule.name }}</label>
            <span v-if="!rule.system" class="tag tag-info">Propia</span>
            <p v-if="rule.description">{{ rule.description }}</p>
            <div class="row-actions">
              <button type="button" class="text-btn" @click="openForm(rule)">Editar</button>
              <button v-if="!rule.system" type="button" class="text-btn danger" @click="toggle(rule)">Desactivar</button>
            </div>
          </div>
          <div class="value">
            <input
              :id="rule.key"
              v-model="form[rule.key]"
              class="input"
              type="number"
              step="1"
              :min="rule.min"
              :max="rule.max"
              inputmode="numeric"
              :aria-invalid="Boolean(errors[rule.key])"
            />
            <span class="unit">{{ rule.unit }}</span>
            <span v-if="errors[rule.key]" class="field-error">{{ errors[rule.key] }}</span>
          </div>
        </div>
      </section>

      <section v-if="inactiveRules.length" class="panel group">
        <h2>Desactivadas <small>{{ inactiveRules.length }}</small></h2>
        <div v-for="rule in inactiveRules" :key="rule.key" class="setting inactive">
          <div class="text">
            <label>{{ rule.name }}</label>
            <p v-if="rule.description">{{ rule.description }}</p>
            <p class="muted">{{ rule.group }} · valor guardado {{ rule.value }} {{ rule.unit }}</p>
          </div>
          <div class="value">
            <button type="button" class="text-btn" @click="openForm(rule)">Editar</button>
            <button type="button" class="text-btn" @click="toggle(rule)">Reactivar</button>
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
          {{ saving ? 'Guardando…' : 'Guardar configuración' }}
        </button>
      </div>
    </form>

    <RuleFormDialog :open="formOpen" :rule="editing" :groups="groupNames" @close="formOpen = false" @saved="onSaved" />
  </section>
</template>

<style scoped>
.rules {
  width: 100%;
  max-width: 820px;
  margin-inline: auto;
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

.text .tag {
  margin-left: 8px;
}

.text p {
  margin: 4px 0 0;
  color: var(--ink-2);
  font-size: 14px;
}

.row-actions {
  display: flex;
  gap: 14px;
  margin-top: 6px;
}

.inactive .text label {
  color: var(--ink-2);
}

.inactive .value {
  display: flex;
  justify-content: flex-end;
  gap: 14px;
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
