<template>
  <section class="panel message">
    <h1>Sin acceso</h1>
    <p>Tu rol no tiene permiso para ver esta pantalla.</p>
    <RouterLink :to="{ name: 'inicio' }">Volver al inicio</RouterLink>
  </section>
</template>

<style scoped>
.message {
  max-width: 480px;
}

.message h1 {
  font-size: 32px;
}

.message p {
  color: var(--ink-2);
}
</style>
