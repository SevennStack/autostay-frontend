<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getBranches, getRoomTypes } from '@/api/catalogs'
import { errorCode } from '@/api/http'
import AdminRoomsPanel from '@/components/admin/AdminRoomsPanel.vue'
import RatesPanel from '@/components/admin/RatesPanel.vue'
import BranchesPanel from '@/components/admin/BranchesPanel.vue'
import GaragesPanel from '@/components/admin/GaragesPanel.vue'

const route = useRoute()
const router = useRouter()

const branches = ref([])
const roomTypes = ref([])
const branchId = ref(null)
const error = ref('')
const notice = ref('')

const TABS = [
  { id: 'habitaciones', label: 'Habitaciones' },
  { id: 'garajes', label: 'Garajes' },
  { id: 'sucursales', label: 'Sucursales' },
  { id: 'tarifas', label: 'Tarifas' },
]

// la pestaña queda en la URL para poder recargar sin perderla
const tab = computed({
  get: () => (TABS.some((t) => t.id === route.query.tab) ? route.query.tab : 'habitaciones'),
  set: (value) => router.replace({ query: { ...route.query, tab: value } }),
})

const branch = computed(() => branches.value.find((b) => b.id === branchId.value))

async function loadCatalogs() {
  try {
    const [branchList, typeList] = await Promise.all([getBranches(), getRoomTypes()])
    branches.value = branchList
    roomTypes.value = typeList
    if (!branches.value.some((b) => b.id === branchId.value)) branchId.value = branches.value[0]?.id ?? null
  } catch (err) {
    error.value = `No se pudo cargar la información (${errorCode(err)}).`
  }
}

onMounted(loadCatalogs)

// "Ver habitaciones" desde una tarjeta de sucursal
function viewRooms(selected) {
  notice.value = ''
  if (!branches.value.some((b) => b.id === selected.id)) {
    notice.value = `${selected.name} todavía no existe en el servidor.`
    return
  }
  branchId.value = selected.id
  tab.value = 'habitaciones'
}
</script>

<template>
  <section class="admin">
    <header class="head">
      <h1>Sucursales y habitaciones</h1>
      <select v-if="['habitaciones', 'garajes'].includes(tab) && branches.length" v-model="branchId" class="input branch" aria-label="Sucursal">
        <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}</option>
      </select>
    </header>

    <nav class="tabs" aria-label="Secciones">
      <button
        v-for="t in TABS"
        :key="t.id"
        type="button"
        :class="{ active: tab === t.id }"
        :aria-current="tab === t.id ? 'page' : undefined"
        @click="tab = t.id"
      >
        {{ t.label }}
      </button>
    </nav>

    <p v-if="notice" class="notice notice-warn">{{ notice }}</p>
    <p v-if="error" class="notice notice-error">{{ error }}</p>

    <template v-else>
      <AdminRoomsPanel v-if="tab === 'habitaciones' && branch" :branch="branch" :room-types="roomTypes" />
      <GaragesPanel v-else-if="tab === 'garajes' && branch" :branch="branch" />
      <BranchesPanel v-else-if="tab === 'sucursales'" @view-rooms="viewRooms" @changed="loadCatalogs" />
      <RatesPanel v-else-if="tab === 'tarifas'" />
    </template>
  </section>
</template>

<style scoped>
.admin {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.head h1 {
  font-size: 30px;
}

.branch {
  width: 220px;
  height: 42px;
}

.tabs {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid var(--line);
}

.tabs button {
  margin-bottom: -1px;
  padding: 10px 16px;
  border: none;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--ink-2);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.tabs button:hover {
  color: var(--ink);
}

.tabs button.active {
  border-bottom-color: var(--crimson);
  color: var(--ink);
}

.tabs button:focus-visible {
  outline: none;
  box-shadow: 0 0 0 4px var(--crimson-ring);
  border-radius: 8px 8px 0 0;
}

@media (max-width: 560px) {
  .branch {
    width: 100%;
  }
}
</style>
