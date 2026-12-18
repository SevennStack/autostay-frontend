<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { createGarage, getGarages, updateGarage } from '@/api/admin'
import { errorCode } from '@/api/http'

const props = defineProps({
  branch: { type: Object, required: true },
})

const ERRORS = {
  garage_code_taken: 'Ya existe un garaje con ese código en esta sucursal.',
  garage_in_use: 'Ese garaje lo usa una habitación activa. Cámbiale el garaje a la habitación antes de retirarlo.',
  garage_not_found: 'Ese garaje ya no existe. La lista se actualizó.',
  invalid_request: 'Revisa los datos: código de 1 a 10 letras, números o guiones.',
  network_error: 'No hay conexión con el servidor.',
}
const CODE_PATTERN = /^[A-Za-z0-9-]{1,10}$/

const garages = ref([])
const loading = ref(true)
const message = ref({ type: '', text: '' })
const form = reactive({ code: '', description: '' })
const saving = ref(false)
const filter = ref('ALL')
const editing = ref(null)
const editDescription = ref('')

const counts = computed(() => ({
  ALL: garages.value.length,
  FREE: garages.value.filter((g) => g.active && !g.roomId).length,
  USED: garages.value.filter((g) => g.roomId).length,
  RETIRED: garages.value.filter((g) => !g.active).length,
}))

const visible = computed(() =>
  garages.value.filter((g) => {
    if (filter.value === 'FREE') return g.active && !g.roomId
    if (filter.value === 'USED') return Boolean(g.roomId)
    if (filter.value === 'RETIRED') return !g.active
    return true
  }),
)

async function load() {
  loading.value = true
  try {
    garages.value = await getGarages(props.branch.id)
  } catch (e) {
    message.value = { type: 'error', text: `No se pudieron cargar los garajes (${errorCode(e)}).` }
  } finally {
    loading.value = false
  }
}

watch(() => props.branch.id, load, { immediate: true })

async function add() {
  message.value = { type: '', text: '' }
  if (!CODE_PATTERN.test(form.code)) {
    message.value = { type: 'error', text: ERRORS.invalid_request }
    return
  }
  saving.value = true
  try {
    const garage = await createGarage({ branchId: props.branch.id, code: form.code, description: form.description || null })
    message.value = { type: 'ok', text: `Garaje ${garage.code} registrado. Ya se puede asignar a una habitación.` }
    form.code = ''
    form.description = ''
    await load()
  } catch (e) {
    const code = errorCode(e)
    message.value = { type: 'error', text: ERRORS[code] ?? `No se pudo registrar (${code}).` }
  } finally {
    saving.value = false
  }
}

async function save(garage, changes) {
  message.value = { type: '', text: '' }
  try {
    await updateGarage(garage.id, { description: garage.description, active: garage.active, ...changes })
    editing.value = null
    await load()
  } catch (e) {
    const code = errorCode(e)
    message.value = { type: 'error', text: ERRORS[code] ?? `No se pudo guardar (${code}).` }
    if (code === 'garage_not_found') load()
  }
}

function startEdit(garage) {
  editing.value = garage.id
  editDescription.value = garage.description ?? ''
}
</script>

<template>
  <div class="garages">
    <form class="panel add" novalidate @submit.prevent="add">
      <div class="add-text">
        <h2>Registrar garaje</h2>
        <p class="muted">Cada habitación de {{ branch.name }} se crea eligiendo un garaje libre de este catálogo.</p>
      </div>
      <div class="field code">
        <label for="garage-code">Código</label>
        <input id="garage-code" v-model.trim="form.code" class="input" maxlength="10" placeholder="G13" autocomplete="off" />
      </div>
      <div class="field desc">
        <label for="garage-desc">Descripción (opcional)</label>
        <input id="garage-desc" v-model.trim="form.description" class="input" maxlength="120" placeholder="Ej.: techado, al fondo" />
      </div>
      <button type="submit" class="btn btn-primary" :disabled="saving">{{ saving ? 'Guardando…' : 'Agregar garaje' }}</button>
    </form>

    <p v-if="message.text" class="notice" :class="message.type === 'ok' ? 'notice-ok' : 'notice-error'" role="status">
      {{ message.text }}
    </p>

    <div class="filters" role="group" aria-label="Filtrar garajes">
      <button
        v-for="f in [
          { id: 'ALL', label: 'Todos' },
          { id: 'FREE', label: 'Libres' },
          { id: 'USED', label: 'Asignados' },
          { id: 'RETIRED', label: 'Retirados' },
        ]"
        :key="f.id"
        type="button"
        class="chip"
        :class="{ active: filter === f.id }"
        @click="filter = f.id"
      >
        {{ f.label }} <b>{{ counts[f.id] }}</b>
      </button>
    </div>

    <p v-if="loading" class="empty-state">Cargando garajes…</p>
    <p v-else-if="!visible.length" class="empty-state">No hay garajes con este filtro.</p>

    <div v-else class="grid">
      <article v-for="g in visible" :key="g.id" class="garage" :class="{ used: g.roomId, retired: !g.active }">
        <header>
          <strong class="code-big">{{ g.code }}</strong>
          <span class="tag" :class="!g.active ? '' : g.roomId ? 'tag-info' : 'tag-ok'">
            {{ !g.active ? 'Retirado' : g.roomId ? `Hab. ${g.roomNumber}` : 'Libre' }}
          </span>
        </header>

        <div v-if="editing === g.id" class="edit">
          <input v-model.trim="editDescription" class="input" maxlength="120" placeholder="Descripción" />
          <div class="row">
            <button type="button" class="text-btn" @click="save(g, { description: editDescription || null })">Guardar</button>
            <button type="button" class="text-btn muted-btn" @click="editing = null">Cancelar</button>
          </div>
        </div>
        <p v-else class="desc-text">{{ g.description || 'Sin descripción' }}</p>

        <footer v-if="editing !== g.id">
          <button type="button" class="text-btn" @click="startEdit(g)">Editar</button>
          <button v-if="g.active && !g.roomId" type="button" class="text-btn danger" @click="save(g, { active: false })">
            Retirar
          </button>
          <button v-else-if="!g.active" type="button" class="text-btn" @click="save(g, { active: true })">Reactivar</button>
        </footer>
      </article>
    </div>
  </div>
</template>

<style scoped>
.garages {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.add {
  display: grid;
  grid-template-columns: minmax(220px, 1.2fr) 140px minmax(200px, 1fr) auto;
  align-items: end;
  gap: 16px;
}

.add h2 {
  margin: 0;
  font-size: 18px;
}

.add p {
  margin: 4px 0 0;
  font-size: 13px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field label {
  font-size: 13px;
  font-weight: 600;
}

.add .btn {
  height: 44px;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  color: var(--ink-2);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.chip b {
  margin-left: 4px;
  color: var(--ink);
}

.chip.active {
  border-color: var(--crimson);
  background: var(--crimson-soft);
  color: var(--ink);
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 12px;
}

.garage {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--line);
  border-left: 4px solid var(--ok);
  border-radius: 14px;
  background: var(--surface);
}

.garage.used {
  border-left-color: var(--info, #6b8cff);
}

.garage.retired {
  border-left-color: var(--line);
  opacity: 0.6;
}

.garage header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.code-big {
  font-size: 24px;
  font-weight: 800;
  letter-spacing: 0.02em;
}

.desc-text {
  margin: 0;
  color: var(--ink-2);
  font-size: 13px;
}

.garage footer,
.edit .row {
  display: flex;
  gap: 14px;
}

.edit {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.danger {
  color: var(--danger);
}

.muted-btn {
  color: var(--ink-2);
}

@media (max-width: 900px) {
  .add {
    grid-template-columns: 1fr;
  }
}
</style>
