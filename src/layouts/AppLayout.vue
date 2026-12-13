<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { menuFor } from '@/config/navigation'
import { useSessionActivity } from '@/composables/useSessionActivity'

const auth = useAuthStore()
const router = useRouter()

useSessionActivity()

const menu = computed(() => menuFor(auth.role))
// /me todavía no trae nombre completo ni nombre de sucursal
const displayName = computed(() => auth.user?.fullName ?? auth.user?.username)
const branchName = computed(() => auth.user?.branchName ?? null)

async function logout() {
  await auth.logout()
  router.replace({ name: 'login' })
}
</script>

<template>
  <div class="shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand-name">AutoStay</span>
        <span v-if="branchName" class="branch">{{ branchName }}</span>
      </div>

      <nav class="tabs" aria-label="Menú principal">
        <RouterLink v-for="item in menu" :key="item.name" :to="{ name: item.name }" class="tab">
          {{ item.title }}
        </RouterLink>
      </nav>

      <div class="user">
        <div class="user-info">
          <RouterLink :to="{ name: 'cambiar-contrasena' }" class="user-name">{{ displayName }}</RouterLink>
          <span class="user-role">{{ auth.role }}</span>
        </div>
        <button type="button" class="logout" @click="logout">Salir</button>
      </div>
    </header>

    <main class="content">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.topbar {
  display: flex;
  align-items: center;
  gap: 32px;
  height: 64px;
  padding: 0 28px;
  background: var(--asphalt);
  color: #fff;
}

.brand {
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex-shrink: 0;
}

.brand-name {
  font-family: var(--display);
  font-size: 26px;
  font-weight: 700;
}

.branch {
  color: var(--asphalt-text);
  font-size: 15px;
}

.tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  overflow-x: auto;
  scrollbar-width: none;
}

.tab {
  padding: 7px 14px;
  border-radius: var(--radius);
  color: var(--asphalt-text);
  font-family: var(--display);
  font-size: 19px;
  font-weight: 600;
  letter-spacing: 0.01em;
  text-decoration: none;
  white-space: nowrap;
}

.tab:hover {
  color: #fff;
  background: var(--asphalt-2);
}

.tab:focus-visible {
  outline: none;
  box-shadow: 0 0 0 3px var(--signal-ring);
}

.tab.router-link-active {
  background: var(--signal);
  color: var(--ink);
}

.user {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-shrink: 0;
}

.user-info {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  line-height: 1.25;
}

.user-name {
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
}

.user-role {
  color: var(--asphalt-text);
  font-size: 14px;
}

.logout {
  padding: 6px 14px;
  border: 1.5px solid var(--asphalt-2);
  border-radius: var(--radius);
  background: none;
  color: #fff;
  font: inherit;
  font-size: 15px;
  font-weight: 500;
  cursor: pointer;
}

.logout:hover,
.logout:focus-visible {
  outline: none;
  border-color: var(--signal);
}

.content {
  flex: 1;
  width: 100%;
  max-width: 1360px;
  margin: 0 auto;
  padding: 32px 28px;
}

@media (max-width: 720px) {
  .topbar {
    gap: 12px;
    padding: 0 12px;
  }

  .user-info {
    display: none;
  }

  .content {
    padding: 20px 16px;
  }
}
</style>
