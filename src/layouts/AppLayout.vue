<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { menuFor } from '@/config/navigation'
import { useSessionActivity } from '@/composables/useSessionActivity'
import LogoMark from '@/components/LogoMark.vue'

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
    <header class="topbar no-print">
      <div class="brand">
        <LogoMark />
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
  background:
    radial-gradient(700px 400px at 100% 0%, rgba(232, 51, 111, 0.12), transparent 70%),
    var(--bg);
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 32px;
  height: 68px;
  padding: 0 28px;
  background: rgba(20, 13, 19, 0.8);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--line);
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.brand-name {
  font-size: 18px;
  font-weight: 700;
}

.branch {
  color: var(--ink-2);
  font-size: 14px;
}

.tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
  overflow-x: auto;
  scrollbar-width: none;
}

.tab {
  padding: 8px 14px;
  border-radius: 10px;
  color: var(--ink-2);
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}

.tab:hover {
  color: var(--ink);
  background: var(--surface-2);
}

.tab:focus-visible {
  outline: none;
  box-shadow: 0 0 0 4px var(--crimson-ring);
}

.tab.router-link-active {
  background: var(--crimson-soft);
  color: var(--coral);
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
  line-height: 1.3;
}

.user-name {
  color: var(--ink);
  font-size: 14px;
  font-weight: 700;
  text-decoration: none;
}

.user-role {
  color: var(--ink-2);
  font-size: 13px;
}

.logout {
  height: 38px;
  padding: 0 16px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.logout:hover,
.logout:focus-visible {
  outline: none;
  border-color: var(--crimson);
  color: var(--coral);
}

.content {
  flex: 1;
  width: 100%;
  max-width: 1360px;
  margin: 0 auto;
  padding: 32px 28px;
}

/* En tablet y teléfono el menú baja a una segunda fila para que se vean todas las opciones */
@media (max-width: 1024px) {
  .topbar {
    flex-wrap: wrap;
    gap: 8px 12px;
    height: auto;
    padding: 10px 12px 8px;
  }

  .brand {
    flex: 1;
  }

  .tabs {
    order: 3;
    flex-basis: 100%;
  }

  .tab {
    padding: 8px 12px;
    font-size: 14px;
  }

  .user {
    gap: 10px;
  }
}

@media (max-width: 720px) {
  .user-role {
    display: none;
  }

  .content {
    padding: 20px 16px;
  }
}
</style>
