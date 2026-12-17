<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CheckInForm from '@/components/stays/CheckInForm.vue'

const route = useRoute()
const router = useRouter()

const TABS = [
  { id: 'entrada', label: 'Entrada' },
  { id: 'salida', label: 'Salida' },
]

const tab = computed({
  get: () => (route.query.tab === 'salida' ? 'salida' : 'entrada'),
  set: (value) => router.replace({ query: { ...route.query, tab: value } }),
})
</script>

<template>
  <section class="stays">
    <h1>Entradas y salidas</h1>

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

    <CheckInForm v-if="tab === 'entrada'" />
    <div v-else class="panel pending">La salida con el cobro se conectará cuando exista su endpoint.</div>
  </section>
</template>

<style scoped>
.stays {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.stays h1 {
  font-size: 30px;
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

.pending {
  color: var(--ink-2);
}
</style>
