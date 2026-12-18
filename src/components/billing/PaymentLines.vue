<script setup>
import { computed } from 'vue'
import { formatQ } from '@/utils/money'

// Métodos de pago de un cobro. Se puede dividir entre dos métodos (por ejemplo, parte en
// efectivo y parte con tarjeta). El servidor valida que la suma sea igual al total.
const props = defineProps({
  total: { type: Number, required: true },
  methods: { type: Array, required: true },
  // con el backend real se paga el total con un solo método y el monto lo fija el servidor
  allowSplit: { type: Boolean, default: true },
  editableAmount: { type: Boolean, default: true },
})

const payments = defineModel({ type: Array, required: true })

const methodById = (id) => props.methods.find((m) => m.id === id)

// Solo es una ayuda visual para la recepcionista; el total lo decide el servidor
const covered = computed(() => payments.value.reduce((sum, p) => sum + (Number(p.amount) || 0), 0))
const missing = computed(() => Math.round((props.total - covered.value) * 100) / 100)

function change(payment) {
  const received = Number(payment.receivedAmount)
  const amount = Number(payment.amount)
  return received > amount ? received - amount : 0
}

function addLine() {
  const used = payments.value.map((p) => p.paymentMethodId)
  const next = props.methods.find((m) => !used.includes(m.id)) ?? props.methods[0]
  payments.value.push({ paymentMethodId: next.id, amount: Math.max(missing.value, 0), receivedAmount: '', reference: '' })
}

function removeLine(index) {
  payments.value.splice(index, 1)
}
</script>

<template>
  <div class="payments">
    <div v-for="(payment, index) in payments" :key="index" class="line">
      <div class="field">
        <label :for="`pay-method-${index}`">Método</label>
        <select :id="`pay-method-${index}`" v-model="payment.paymentMethodId" class="input">
          <option v-for="method in methods" :key="method.id" :value="method.id">{{ method.name }}</option>
        </select>
      </div>

      <div class="field">
        <label :for="`pay-amount-${index}`">Monto</label>
        <input
          :id="`pay-amount-${index}`"
          v-model.number="payment.amount"
          class="input"
          type="number"
          min="0.01"
          step="0.01"
          inputmode="decimal"
          :readonly="!editableAmount"
        />
      </div>

      <div v-if="methodById(payment.paymentMethodId)?.isCash" class="field">
        <label :for="`pay-received-${index}`">Recibido</label>
        <input
          :id="`pay-received-${index}`"
          v-model.number="payment.receivedAmount"
          class="input"
          type="number"
          min="0"
          step="0.01"
          inputmode="decimal"
          :placeholder="String(payment.amount || '')"
        />
        <span v-if="change(payment) > 0" class="hint">Cambio: {{ formatQ(change(payment)) }}</span>
      </div>

      <div v-else-if="allowSplit" class="field">
        <label :for="`pay-ref-${index}`">Autorización</label>
        <input
          :id="`pay-ref-${index}`"
          v-model.trim="payment.reference"
          class="input"
          maxlength="40"
          placeholder="Opcional"
        />
        <span class="hint">Si se deja vacía, el sistema simula una.</span>
      </div>

      <button
        v-if="payments.length > 1"
        type="button"
        class="text-btn danger remove"
        :aria-label="`Quitar el pago ${index + 1}`"
        @click="removeLine(index)"
      >
        Quitar
      </button>
    </div>

    <div class="foot">
      <button v-if="allowSplit && payments.length < 2" type="button" class="text-btn" @click="addLine">
        Dividir el pago
      </button>
      <span v-if="missing > 0" class="warn">Falta cubrir {{ formatQ(missing) }}</span>
      <span v-else-if="missing < 0" class="warn">Los pagos pasan el total por {{ formatQ(-missing) }}</span>
    </div>
  </div>
</template>

<style scoped>
.payments {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.line {
  display: grid;
  grid-template-columns: 1.1fr 1fr 1fr auto;
  gap: 10px;
  align-items: start;
}

.line .input {
  height: 44px;
}

.hint {
  color: var(--ink-2);
  font-size: 13px;
}

.remove {
  margin-top: 34px;
}

.foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 10px;
}

.warn {
  color: var(--alert);
  font-size: 14px;
  font-weight: 600;
}

@media (max-width: 640px) {
  .line {
    grid-template-columns: 1fr 1fr;
  }

  .remove {
    margin-top: 0;
  }
}
</style>
