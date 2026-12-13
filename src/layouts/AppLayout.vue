<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { menuFor } from '@/config/navigation'
import { roleLabel } from '@/config/roles'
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
          <span class="user-role">{{ roleLabel(auth.role) }}</span>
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
  gap: 28px;
  height: 52px;
  padding: 0 24px;
  background: var(--dark);
  color: #fff;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.brand-name {
  font-size: 17px;
  font-weight: 700;
}

.branch {
  padding: 1px 7px;
  border: 1px solid var(--dark-text);
  border-radius: 3px;
  color: var(--dark-text);
  font-size: 12px;
  font-weight: 500;
}

.tabs {
  display: flex;
  gap: 2px;
  flex: 1;
  overflow-x: auto;
  scrollbar-width: none;
}

.tab {
  display: flex;
  align-items: center;
  padding: 0 12px;
  border-bottom: 3px solid transparent;
  color: var(--dark-text);
  font-size: 14px;
  text-decoration: none;
  white-space: nowrap;
}

.tab:hover {
  color: #fff;
}

.tab.router-link-active {
  border-bottom-color: var(--accent);
  color: #fff;
  font-weight: 600;
}

.user {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-shrink: 0;
}

.user-info {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  line-height: 1.2;
}

.user-name {
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
}

.user-role {
  color: var(--dark-text);
  font-size: 11px;
}

.logout {
  padding: 0;
  border: none;
  background: none;
  color: var(--dark-text);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.logout:hover {
  color: #fff;
}

.content {
  flex: 1;
  padding: 22px 28px;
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
    padding: 16px;
  }
}
</style>
