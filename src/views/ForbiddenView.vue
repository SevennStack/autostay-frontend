<script setup>
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { menuFor } from '@/config/navigation'

const auth = useAuthStore()
const screens = computed(() => menuFor(auth.role))
</script>

<template>
  <section class="forbidden">
    <div class="card panel">
      <span class="lock" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="4" y="10.5" width="16" height="10" rx="2.5" />
          <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
        </svg>
      </span>
      <h1>Esta pantalla no es para tu rol</h1>
      <p class="lead">
        Entraste como <strong>{{ auth.role ?? 'usuario' }}</strong>. Si necesitas este acceso, pídeselo al administrador.
      </p>

      <div v-if="screens.length" class="go">
        <p class="go-title">Puedes ir a</p>
        <div class="links">
          <RouterLink v-for="s in screens" :key="s.name" :to="{ name: s.name }" class="link">{{ s.title }}</RouterLink>
        </div>
      </div>
      <RouterLink v-else :to="{ name: 'inicio' }" class="btn btn-primary">Volver al inicio</RouterLink>
    </div>
  </section>
</template>

<style scoped>
.forbidden {
  display: grid;
  min-height: calc(100vh - 200px);
  place-items: center;
  padding: 24px 0;
}

.card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  width: min(560px, 100%);
  padding: 40px 32px;
  text-align: center;
}

.lock {
  display: grid;
  width: 68px;
  height: 68px;
  place-items: center;
  border-radius: 50%;
  background: var(--crimson-soft);
  color: var(--coral);
}

h1 {
  margin: 6px 0 0;
  font-size: 26px;
}

.lead {
  max-width: 400px;
  margin: 0;
  color: var(--ink-2);
  line-height: 1.5;
}

.lead strong {
  color: var(--ink);
}

.go {
  width: 100%;
  margin-top: 10px;
  padding-top: 20px;
  border-top: 1px solid var(--line);
}

.go-title {
  margin: 0 0 12px;
  color: var(--ink-2);
  font-size: 13px;
}

.links {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}

.link {
  padding: 9px 16px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--bg);
  color: var(--ink);
  font-weight: 600;
  text-decoration: none;
}

.link:hover {
  border-color: var(--crimson);
  background: var(--crimson-soft);
}

.link:focus-visible {
  outline: none;
  box-shadow: 0 0 0 4px var(--crimson-ring);
}
</style>
