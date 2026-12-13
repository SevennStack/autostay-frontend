<script setup>
import { useRoute } from 'vue-router'

const route = useRoute()
</script>

<template>
  <section>
    <h1 class="title">{{ route.meta.title }}</h1>
    <div class="panel empty">Esta pantalla todavía no está conectada al backend.</div>
  </section>
</template>

<style scoped>
.title {
  margin-bottom: 16px;
  font-size: 22px;
}

.empty {
  color: var(--ink-2);
}
</style>
