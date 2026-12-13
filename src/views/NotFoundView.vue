<template>
  <main class="wrap">
    <section class="panel message">
      <h1>Página no encontrada</h1>
      <p>La dirección que buscas no existe.</p>
      <RouterLink to="/">Ir al inicio</RouterLink>
    </section>
  </main>
</template>

<style scoped>
.wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  padding: 16px;
}

.message {
  max-width: 420px;
}

.message h1 {
  font-size: 28px;
}

.message p {
  color: var(--ink-2);
}
</style>
