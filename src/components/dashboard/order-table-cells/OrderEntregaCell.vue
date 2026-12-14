<script setup lang="ts">
import { computed } from "vue";
import { Calendar } from "lucide-vue-next";
import InfoTooltip from "@/components/ui/tooltip/InfoTooltip.vue";
import type { PedidoHistorialListItemDto } from "@/types/orders/orderHistoryDto";
import {
  formatDate,
  getEntregaDescription,
  getEntregaTexto,
  getEntregaPendienteTexto,
  isTerminalOrderStatus,
} from "@/utils/orderDisplay";

const props = defineProps<{
  row: PedidoHistorialListItemDto;
  value: unknown;
}>();

const fecha = computed(() => props.row.fecha_entrega_acordada);
const fechaSolicitada = computed(() => props.row.fecha_entrega_solicitada);
// Sin fecha acordada (COTIZANDO / PENDIENTE_CONFIRMACION): se muestra un
// marcador ("Por cotizar" / "Por confirmar") en lugar de la fecha firme.
const fechaTexto = computed(() =>
  fecha.value ? formatDate(fecha.value) : getEntregaPendienteTexto(props.row.estado),
);
const subtitulo = computed(() => {
  if (fecha.value) {
    return isTerminalOrderStatus(props.row.estado) ? "" : getEntregaTexto(fecha.value);
  }
  if (fechaSolicitada.value) return `Entrega deseada: ${formatDate(fechaSolicitada.value)}`;
  return "";
});
const tooltipText = computed(() => getEntregaDescription(props.row));
</script>

<template>
  <div class="inline-flex flex-col items-start gap-1">
    <InfoTooltip :heading="fechaTexto" :text="tooltipText">
      <button
        type="button"
        :aria-label="`${fechaTexto}. ${tooltipText}`"
        :class="[
          'inline-flex cursor-help items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-sm font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          fecha
            ? 'bg-brand-surface text-brand-ink'
            : 'bg-muted text-muted-foreground',
        ]"
      >
        <Calendar class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {{ fechaTexto }}
      </button>
    </InfoTooltip>
    <span v-if="subtitulo" class="text-xs text-muted-foreground tabular-nums">{{ subtitulo }}</span>
  </div>
</template>
