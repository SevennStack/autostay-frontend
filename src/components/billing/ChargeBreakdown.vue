<script setup>
import { computed } from 'vue'
import { formatQ } from '@/utils/money'
import { formatMinutes } from '@/utils/time'

// Presenta el desglose tal como lo devuelve el servidor; aquí no se calcula nada
const props = defineProps({
  charge: { type: Object, required: true },
  totalLabel: { type: String, default: 'Total a cobrar' },
})

const overtimeDetail = computed(() => {
  const c = props.charge
  if (!c.overtimeMinutes) return 'Salió dentro del turno.'
  const grace = c.graceMinutes == null ? '' : ` de ${c.graceMinutes} min`
  if (!c.overtimeIntervals) return `${formatMinutes(c.overtimeMinutes)} fuera del turno, dentro de la tolerancia${grace}.`
  const rate = c.overtimeHourlyRate ? ` a ${formatQ(c.overtimeHourlyRate)} la hora` : ''
  const size = c.intervalMinutes == null ? '' : ` de ${c.intervalMinutes} min`
  return `${formatMinutes(c.overtimeMinutes)} fuera del turno: ${c.overtimeIntervals} fracciones${size}${rate}.`
})
</script>

<template>
  <dl class="breakdown">
    <div class="row">
      <dt>
        Turno de {{ charge.stayShiftName.toLowerCase() }}
        <small>
          {{ charge.roomType }}<template v-if="Number(charge.surchargePercentage) > 0">
            , incluye recargo del {{ Number(charge.surchargePercentage) }} %</template
          >
        </small>
      </dt>
      <dd>{{ formatQ(charge.shiftPrice) }}</dd>
    </div>

    <div class="row">
      <dt>
        Tiempo extra
        <small>{{ overtimeDetail }}</small>
      </dt>
      <dd>{{ formatQ(charge.overtimeCharge) }}</dd>
    </div>

    <div class="row">
      <dt>
        Consumos
        <small v-if="!charge.consumptionLines.length">Sin pedidos entregados.</small>
        <ul v-else class="lines">
          <li v-for="(line, index) in charge.consumptionLines" :key="index">
            {{ line.quantity }} × {{ line.name }} <span>{{ formatQ(line.subtotal) }}</span>
          </li>
        </ul>
      </dt>
      <dd>{{ formatQ(charge.consumptionAmount) }}</dd>
    </div>

    <div v-if="Number(charge.discountAmount) > 0" class="row minus">
      <dt>
        Descuento de cliente frecuente
        <small>Visita n.º {{ charge.visitsThisMonth }} del mes, {{ Number(charge.discountPercentage) }} %.</small>
      </dt>
      <dd>−{{ formatQ(charge.discountAmount) }}</dd>
    </div>

    <div v-if="Number(charge.appliedDeposit) > 0" class="row minus">
      <dt>
        Anticipo de la reserva
        <small>Pagado al reservar.</small>
      </dt>
      <dd>−{{ formatQ(charge.appliedDeposit) }}</dd>
    </div>

    <div class="row total">
      <dt>{{ totalLabel }}</dt>
      <dd>{{ formatQ(charge.total) }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.breakdown {
  display: flex;
  flex-direction: column;
  margin: 0;
}

.row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid var(--line);
}

.row dt {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-weight: 600;
}

.row small {
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 500;
}

.row dd {
  margin: 0;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.minus dd {
  color: var(--ok);
}

.lines {
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 500;
}

.lines span {
  margin-left: 6px;
}

.total {
  border-bottom: none;
  padding-top: 16px;
}

.total dt {
  font-size: 17px;
}

.total dd {
  font-size: 26px;
  font-weight: 800;
}
</style>
