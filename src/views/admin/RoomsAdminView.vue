<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getBranches, getRoomTypes } from '@/api/catalogs'
import { errorCode } from '@/api/http'
import AdminRoomsPanel from '@/components/admin/AdminRoomsPanel.vue'
import RatesPanel from '@/components/admin/RatesPanel.vue'

const route = useRoute()
const router = useRouter()

const branches = ref([])
const roomTypes = ref([])
const branchId = ref(null)
const error = ref('')

// la pestaña queda en la URL para poder recargar sin perderla
const tab = computed({
  get: () => (route.query.tab === 'tarifas' ? 'tarifas' : 'habitaciones'),
  set: (value) => router.replace({ query: { ...route.query, tab: value } }),
})

const branch = computed(() => branches.value.find((b) => b.id === branchId.value))

onMounted(async () => {
  try {
    const [branchList, typeList] = await Promise.all([getBranches(), getRoomTypes()])
    branches.value = branchList
    roomTypes.value = typeList
    branchId.value = branches.value[0]?.id ?? null
  } catch (err) {
    error.value = `No se pudo cargar la información (${errorCode(err)}).`
  }
})
</script>

<template>
  <section class="admin">
    <header class="head">
      <h1>Sucursales y habitaciones</h1>
      <select v-if="tab === 'habitaciones' && branches.length" v-model="branchId" class="input branch" aria-label="Sucursal">
        <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}</option>
      </select>
    </header>

    <nav class="tabs" aria-label="Secciones">
      <button type="button" :class="{ active: tab === 'habitaciones' }" @click="tab = 'habitaciones'">
        Habitaciones
      </button>
      <button type="button" :class="{ active: tab === 'tarifas' }" @click="tab = 'tarifas'">Tarifas</button>
    </nav>

    <p v-if="error" class="notice notice-error">{{ error }}</p>

    <template v-else>
      <AdminRoomsPanel v-if="tab === 'habitaciones' && branch" :branch="branch" :room-types="roomTypes" />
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
