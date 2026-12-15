<script setup>
defineProps({
  page: { type: Number, required: true }, // base 0, igual que el backend
  totalPages: { type: Number, required: true },
  totalElements: { type: Number, required: true },
  label: { type: String, default: 'resultados' },
  singular: { type: String, default: 'resultado' },
})

defineEmits(['change'])
</script>

<template>
  <nav v-if="totalElements > 0" class="pagination" aria-label="Paginación">
    <span class="total">{{ totalElements }} {{ totalElements === 1 ? singular : label }}</span>
    <div v-if="totalPages > 1" class="controls">
      <button type="button" class="btn btn-secondary" :disabled="page === 0" @click="$emit('change', page - 1)">
        Anterior
      </button>
      <span class="current">Página {{ page + 1 }} de {{ totalPages }}</span>
      <button
        type="button"
        class="btn btn-secondary"
        :disabled="page >= totalPages - 1"
        @click="$emit('change', page + 1)"
      >
        Siguiente
      </button>
    </div>
  </nav>
</template>

<style scoped>
.pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.total,
.current {
  color: var(--ink-2);
  font-size: 14px;
}

.controls {
  display: flex;
  align-items: center;
  gap: 12px;
}

.controls .btn {
  height: 38px;
  padding: 0 14px;
  font-size: 14px;
}
</style>
