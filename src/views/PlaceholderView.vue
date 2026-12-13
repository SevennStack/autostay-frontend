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
  margin-bottom: 20px;
  font-size: 42px;
}

.empty {
  padding: 28px;
  color: var(--ink-2);
}

@media (max-width: 720px) {
  .title {
    font-size: 32px;
  }
}
</style>
