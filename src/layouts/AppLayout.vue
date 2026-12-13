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
  align-items: stretch;
  gap: 36px;
  height: 60px;
  padding: 0 28px;
  background: var(--night);
  color: #fff;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.brand-name {
  font-family: var(--display);
  font-size: 24px;
  font-weight: 500;
}

.branch {
  color: var(--night-text);
  font-size: 14px;
}

.tabs {
  display: flex;
  gap: 4px;
  flex: 1;
  overflow-x: auto;
  scrollbar-width: none;
}

.tab {
  display: flex;
  align-items: center;
  padding: 0 14px;
  border-bottom: 2px solid transparent;
  color: var(--night-text);
  font-size: 15px;
  text-decoration: none;
  white-space: nowrap;
}

.tab:hover {
  color: #fff;
}

.tab:focus-visible {
  outline: none;
  color: #fff;
  background: var(--night-2);
}

.tab.router-link-active {
  border-bottom-color: var(--brass);
  color: #fff;
}

.user {
  display: flex;
  align-items: center;
  gap: 20px;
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
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
}

.user-role {
  color: var(--night-text);
  font-size: 13px;
}

.logout {
  padding: 6px 12px;
  border: 1px solid var(--night-2);
  border-radius: var(--radius);
  background: none;
  color: var(--night-text);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}

.logout:hover,
.logout:focus-visible {
  outline: none;
  border-color: var(--brass);
  color: #fff;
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
