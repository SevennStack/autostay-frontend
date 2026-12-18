<script setup>
import { onMounted, ref, watch } from 'vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, required: true },
  wide: { type: Boolean, default: false },
})

const emit = defineEmits(['close'])
const dialog = ref(null)

function sync(open) {
  if (!dialog.value) return
  if (open && !dialog.value.open) dialog.value.showModal()
  if (!open && dialog.value.open) dialog.value.close()
}

watch(() => props.open, sync)
onMounted(() => sync(props.open))
</script>

<template>
  <!-- <dialog> nativo: atrapa el foco y se cierra con Escape -->
  <dialog ref="dialog" class="dialog" :class="{ wide }" @close="emit('close')">
    <header class="dialog-head">
      <h2>{{ title }}</h2>
      <button type="button" class="close" aria-label="Cerrar" @click="emit('close')">×</button>
    </header>
    <slot />
  </dialog>
</template>

<style scoped>
.dialog {
  width: min(480px, calc(100vw - 32px));
  padding: 28px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 30px 80px -30px rgba(0, 0, 0, 0.8);
}

.dialog.wide {
  width: min(680px, calc(100vw - 32px));
}

.dialog::backdrop {
  background: rgba(10, 6, 10, 0.7);
  backdrop-filter: blur(3px);
}

.dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.dialog-head h2 {
  font-size: 21px;
}

.close {
  width: 34px;
  height: 34px;
  border: none;
  border-radius: 10px;
  background: none;
  color: var(--ink-2);
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
}

.close:hover {
  background: var(--surface-2);
  color: var(--ink);
}
</style>
