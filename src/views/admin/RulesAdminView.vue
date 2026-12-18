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
const changedCount = computed(() => Object.keys(changed.value).length)

// Solo lo que se ve: la categoría elegida en la barra lateral y la búsqueda. No toca los datos ni lo que se
// guarda; los valores escritos en reglas ocultas se conservan en `form`.
const selected = ref('all') // 'all' | 'inactive' | 'group:<título>'
const query = ref('')

const groupKey = (group) => `group:${group.title}`

const currentCategory = computed(() => {
  if (selected.value === 'inactive') return inactiveRules.value.length ? 'inactive' : 'all'
  if (selected.value.startsWith('group:')) return groups.value.some((g) => groupKey(g) === selected.value) ? selected.value : 'all'
  return 'all'
})

const fold = (text) => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const needle = computed(() => fold(query.value).trim())
const matches = (rule) =>
  !needle.value || [rule.name, rule.key, rule.reference, rule.description, rule.group].some((field) => fold(field).includes(needle.value))

const visibleGroups = computed(() => {
  if (currentCategory.value === 'inactive') return []
  return groups.value
    .filter((g) => currentCategory.value === 'all' || groupKey(g) === currentCategory.value)
    .map((g) => ({ ...g, rules: g.rules.filter(matches) }))
    .filter((g) => g.rules.length)
})

const visibleInactive = computed(() =>
  currentCategory.value === 'all' || currentCategory.value === 'inactive' ? inactiveRules.value.filter(matches) : [],
)

const nothingToShow = computed(() => !visibleGroups.value.length && !visibleInactive.value.length)

const countLabel = (n) => `${n} ${n === 1 ? 'regla' : 'reglas'}`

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
      <div class="head-actions">
        <div class="search">
          <svg class="search-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2" />
            <path d="m20 20-3.5-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
          <input
            v-model="query"
            class="input"
            type="search"
            maxlength="100"
            placeholder="Buscar regla o código…"
            aria-label="Buscar regla o código"
          />
        </div>
        <button type="button" class="btn btn-primary" :disabled="loading" @click="openForm()">
          <span aria-hidden="true">+</span> Nueva regla
        </button>
      </div>
    </header>

    <p v-if="!SETTINGS_CONNECTED" class="notice notice-warn">
      Vista previa: muestra los valores sembrados en la base, pero el backend todavía no permite editarlos, así que los
      cambios no se guardan.
    </p>

    <p v-if="loading" class="empty-state">Cargando configuración…</p>

    <div v-else class="layout">
      <nav class="panel side-card cats" aria-label="Categorías de reglas">
        <div class="side-head">
          <span class="side-title">Categorías</span>
          <span class="mono">{{ groups.length }} {{ groups.length === 1 ? 'grupo' : 'grupos' }}</span>
        </div>
        <div class="cats-list">
          <button
            type="button"
            class="cat"
            :class="{ active: currentCategory === 'all' }"
            :aria-pressed="currentCategory === 'all'"
            @click="selected = 'all'"
          >
            <span class="cat-top">
              <span class="cat-name">Todas las reglas</span>
              <span class="cat-meta">{{ activeRules.length }}</span>
            </span>
            <span class="cat-sub">Vista general del sistema</span>
          </button>

          <button
            v-for="group in groups"
            :key="group.title"
            type="button"
            class="cat"
            :class="{ active: currentCategory === groupKey(group) }"
            :aria-pressed="currentCategory === groupKey(group)"
            @click="selected = groupKey(group)"
          >
            <span class="cat-top">
              <span class="cat-name">{{ group.title }}</span>
              <span v-if="group.reference" class="cat-meta">{{ group.reference }}</span>
            </span>
            <span class="cat-sub">{{ group.rules.map((r) => r.name).join(', ') }}</span>
          </button>

          <button
            v-if="inactiveRules.length"
            type="button"
            class="cat"
            :class="{ active: currentCategory === 'inactive' }"
            :aria-pressed="currentCategory === 'inactive'"
            @click="selected = 'inactive'"
          >
            <span class="cat-top">
              <span class="cat-name">Desactivadas</span>
              <span class="cat-meta">{{ inactiveRules.length }}</span>
            </span>
            <span class="cat-sub">Se pueden reactivar</span>
          </button>
        </div>
      </nav>

      <aside class="panel side-card status" aria-label="Estado de la configuración">
        <div class="status-head">
          <svg class="state-icon" :class="{ pending: changedCount }" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2" />
            <path
              v-if="!changedCount"
              d="m8 12.5 2.8 2.8L16 9.8"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path v-else d="M12 7.5v5.5M12 16.2v.1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
          <span class="status-title">Estado operativo</span>
          <span class="tag" :class="changedCount ? 'tag-warn' : 'tag-ok'">{{ changedCount ? 'Pendiente' : 'Vigente' }}</span>
        </div>
        <dl class="status-data">
          <div>
            <dt>Reglas activas</dt>
            <dd class="mono">{{ countLabel(activeRules.length) }}</dd>
          </div>
          <div>
            <dt>Sin guardar</dt>
            <dd class="mono">{{ changedCount }}</dd>
          </div>
        </dl>
        <p class="status-note">Los cambios guardados se aplican de inmediato a nuevos turnos y reservaciones.</p>
      </aside>

      <form class="main" novalidate @submit.prevent="save">
        <p v-if="nothingToShow" class="empty-state">
          {{ needle ? 'Ninguna regla coincide con la búsqueda.' : 'No hay reglas para mostrar.' }}
          <button v-if="needle && currentCategory !== 'all'" type="button" class="text-btn" @click="selected = 'all'">
            Buscar en todas las reglas
          </button>
        </p>

        <div v-else class="group-grid">
          <section v-for="group in visibleGroups" :key="group.title" class="panel group">
            <header class="group-head">
              <h2>{{ group.title }}</h2>
              <span v-if="group.reference" class="ref">{{ group.reference }}</span>
              <span class="count">{{ countLabel(group.rules.length) }}</span>
            </header>
            <div class="group-rules">
              <div v-for="rule in group.rules" :key="rule.key" class="setting">
                <div class="text">
                  <div class="title">
                    <label class="name" :for="rule.key">{{ rule.name }}</label>
                    <span v-if="!rule.system" class="tag tag-info">Propia</span>
                  </div>
                  <p v-if="rule.description" class="desc">{{ rule.description }}</p>
                  <div class="row-actions">
                    <button type="button" class="text-btn" @click="openForm(rule)">Editar</button>
                    <button v-if="!rule.system" type="button" class="text-btn danger" @click="toggle(rule)">Desactivar</button>
                  </div>
                </div>
                <div class="value">
                  <div class="value-box">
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
                  </div>
                  <span v-if="errors[rule.key]" class="field-error">{{ errors[rule.key] }}</span>
                </div>
              </div>
            </div>
          </section>

          <section v-if="visibleInactive.length" class="panel group">
            <header class="group-head">
              <h2>Desactivadas</h2>
              <span class="count">{{ countLabel(visibleInactive.length) }}</span>
            </header>
            <div class="group-rules">
              <div v-for="rule in visibleInactive" :key="rule.key" class="setting inactive">
                <div class="text">
                  <div class="title"><span class="name">{{ rule.name }}</span></div>
                  <p v-if="rule.description" class="desc">{{ rule.description }}</p>
                  <p class="desc">{{ rule.group }} · valor guardado {{ rule.value }} {{ rule.unit }}</p>
                </div>
                <div class="value actions">
                  <button type="button" class="text-btn" @click="openForm(rule)">Editar</button>
                  <button type="button" class="text-btn" @click="toggle(rule)">Reactivar</button>
                </div>
              </div>
            </div>
          </section>
        </div>

        <div class="action-bar">
          <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
            {{ message.text }}
          </p>
          <p v-else class="hint">
            {{ changedCount ? `${changedCount} ${changedCount === 1 ? 'cambio' : 'cambios'} sin guardar` : 'Sin cambios por guardar' }}
          </p>
          <div class="bar-buttons">
            <button type="button" class="btn btn-secondary" :disabled="!changedCount" @click="reset">Descartar cambios</button>
            <button type="submit" class="btn btn-primary" :disabled="saving || !changedCount">
              {{ saving ? 'Guardando…' : 'Guardar configuración' }}
            </button>
          </div>
        </div>
      </form>
    </div>

    <RuleFormDialog :open="formOpen" :rule="editing" :groups="groupNames" @close="formOpen = false" @saved="onSaved" />
  </section>
</template>

<style scoped>
.rules {
  --mono: ui-monospace, SFMono-Regular, Menlo, monospace;
  gap: 24px;
}

.mono {
  font-family: var(--mono);
}

/* Encabezado */
.rules .page-head {
  align-items: center;
  padding-bottom: 22px;
  border-bottom: 1px solid var(--line);
}

.head-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.head-actions .btn {
  height: 42px;
  padding: 0 18px;
  font-size: 15px;
}

.search {
  position: relative;
}

.search-icon {
  position: absolute;
  top: 50%;
  left: 14px;
  color: var(--ink-2);
  transform: translateY(-50%);
  pointer-events: none;
}

.search .input {
  width: 280px;
  height: 42px;
  padding-left: 38px;
  font-size: 14px;
}

/* Distribución: categorías y estado a la izquierda, reglas a la derecha */
.layout {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  grid-template-areas:
    'cats main'
    'status main';
  grid-template-rows: auto 1fr;
  gap: 20px;
  align-items: start;
}

.cats {
  grid-area: cats;
}

.status {
  grid-area: status;
}

.main {
  grid-area: main;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.side-card {
  padding: 18px;
}

.side-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
  color: var(--ink-2);
  font-size: 12px;
}

.side-title {
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.cats-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg);
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.cat:hover {
  border-color: var(--crimson-ring);
}

.cat:focus-visible {
  outline: none;
  box-shadow: 0 0 0 4px var(--crimson-ring);
}

.cat.active {
  border-color: var(--crimson);
  background: var(--crimson-soft);
}

.cat-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.cat-name {
  font-size: 15px;
  font-weight: 700;
}

.cat-meta {
  flex-shrink: 0;
  color: var(--ink-2);
  font-family: var(--mono);
  font-size: 12px;
}

.cat-sub {
  overflow: hidden;
  color: var(--ink-2);
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cat.active .cat-sub,
.cat.active .cat-meta {
  color: var(--coral);
}

/* Estado operativo */
.status-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--line);
}

.state-icon {
  flex-shrink: 0;
  color: var(--ok);
}

.state-icon.pending {
  color: var(--alert);
}

.status-title {
  flex: 1;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
}

.status-data {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin: 14px 0;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--line);
}

.status-data dt {
  color: var(--ink-2);
  font-size: 12px;
}

.status-data dd {
  margin: 2px 0 0;
  font-size: 14px;
  font-weight: 600;
}

.status-note {
  margin: 0;
  color: var(--ink-2);
  font-size: 13px;
}

/* Tarjetas de reglas */
.group-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  align-items: start;
}

.group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.group-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--line);
}

.group-head h2 {
  font-size: 18px;
}

.ref {
  padding: 2px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--bg);
  color: var(--ink-2);
  font-family: var(--mono);
  font-size: 11px;
}

.count {
  margin-left: auto;
  color: var(--ink-2);
  font-family: var(--mono);
  font-size: 12px;
}

.group-rules {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}

.setting {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 16px;
  align-items: start;
  padding: 18px 0;
}

.setting + .setting {
  border-top: 1px solid var(--line);
}

.group-rules .setting:last-child {
  padding-bottom: 0;
}

.title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.name {
  font-weight: 700;
}

.desc {
  margin: 4px 0 0;
  color: var(--ink-2);
  font-size: 13px;
}

.row-actions {
  display: flex;
  gap: 14px;
  margin-top: 8px;
  font-size: 13px;
}

.inactive .name {
  color: var(--ink-2);
}

.value {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}

.value.actions {
  flex-direction: row;
  align-items: center;
  gap: 14px;
  font-size: 13px;
}

.value-box {
  display: flex;
  align-items: center;
  gap: 8px;
}

.value-box .input {
  width: 80px;
  height: 44px;
  padding: 0 12px;
  font-family: var(--mono);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  text-align: right;
  appearance: textfield;
  -moz-appearance: textfield;
}

.value-box .input::-webkit-inner-spin-button,
.value-box .input::-webkit-outer-spin-button {
  margin: 0;
  -webkit-appearance: none;
}

.unit {
  min-width: 32px;
  color: var(--ink-2);
  font-size: 13px;
}

.value .field-error {
  max-width: 160px;
  text-align: right;
}

.empty-state .text-btn {
  margin-left: 8px;
}

/* Barra de guardado: queda a la vista aunque la lista sea larga */
.action-bar {
  position: sticky;
  bottom: 16px;
  z-index: 5;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--glass);
  backdrop-filter: blur(12px);
}

.action-bar .notice,
.action-bar .hint {
  flex: 1 1 240px;
  margin: 0;
}

.hint {
  color: var(--ink-2);
  font-size: 14px;
}

.bar-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-left: auto;
}

.bar-buttons .btn {
  height: 44px;
  font-size: 15px;
}

/* Dos tarjetas por fila; la última, si queda sola, ocupa todo el ancho con sus reglas lado a lado */
@media (min-width: 1181px) {
  .group-grid > .group:last-child:nth-child(odd) {
    grid-column: 1 / -1;
  }

  .group-grid > .group:last-child:nth-child(odd) .group-rules {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .group-grid > .group:last-child:nth-child(odd) .setting + .setting {
    border-top: none;
  }

  .group-grid > .group:last-child:nth-child(odd) .setting:nth-child(odd) {
    padding-right: 24px;
  }

  .group-grid > .group:last-child:nth-child(odd) .setting:nth-child(even) {
    padding-left: 24px;
    border-left: 1px solid var(--line);
  }

  .group-grid > .group:last-child:nth-child(odd) .setting:nth-child(n + 3) {
    border-top: 1px solid var(--line);
  }

  .group-grid > .group:last-child:nth-child(odd) .setting:nth-last-child(-n + 2):nth-child(odd),
  .group-grid > .group:last-child:nth-child(odd) .setting:last-child {
    padding-bottom: 0;
  }
}

@media (max-width: 1180px) {
  .group-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* Tablet: las categorías pasan arriba y el estado queda después de las reglas */
@media (max-width: 1024px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'cats'
      'main'
      'status';
    grid-template-rows: auto;
  }

  .cats-list {
    flex-direction: row;
    padding-bottom: 4px;
    overflow-x: auto;
  }

  .cat {
    flex: 0 0 210px;
    width: auto;
  }
}

@media (max-width: 640px) {
  .head-actions,
  .search,
  .search .input {
    width: 100%;
  }

  .head-actions .btn {
    flex: 1;
  }

  .setting {
    grid-template-columns: minmax(0, 1fr);
  }

  .value,
  .value.actions {
    align-items: flex-start;
  }

  .value .field-error {
    max-width: none;
    text-align: left;
  }

  .bar-buttons {
    width: 100%;
  }

  .bar-buttons .btn {
    flex: 1;
  }
}
</style>
