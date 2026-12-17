<script setup>
import { computed } from 'vue'
import ManagerCash from '@/components/cash/ManagerCash.vue'
import ReceptionCash from '@/components/cash/ReceptionCash.vue'
import { CASH_CONNECTED } from '@/api/cash'
import { ROLES } from '@/config/roles'
import { useAuthStore } from '@/stores/auth'

// Recepción abre y cierra su propia caja; gerencia ve todas, cierra y reabre (RN-06)
const auth = useAuthStore()
const isManager = computed(() => auth.role === ROLES.MANAGER)
</script>

<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h1>Caja</h1>
        <p class="page-sub">
          {{ isManager ? 'Cierres por turno, diferencias y reaperturas.' : 'Tu caja del turno: apertura, cobros y cierre.' }}
        </p>
      </div>
    </header>

    <p v-if="!CASH_CONNECTED" class="notice notice-warn">
      Vista previa con datos de ejemplo: el backend todavía no publica la caja.
    </p>

    <ManagerCash v-if="isManager" />
    <ReceptionCash v-else />
  </section>
</template>
