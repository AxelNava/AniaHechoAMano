<script setup lang="ts">
import { computed } from "vue";
import { AlertTriangle } from "lucide-vue-next";
import InfoTooltip from "@/components/ui/tooltip/InfoTooltip.vue";
import type { PedidoHistorialListItemDto } from "@/types/orders/orderHistoryDto";
import {
  getEstadoColor,
  getEstadoDescription,
  getEstadoLabel,
  RETRASADO_DESCRIPTION,
} from "@/utils/orderDisplay";

const props = defineProps<{
  row: PedidoHistorialListItemDto;
  value: unknown;
}>();

const estadoTooltip = computed(() => getEstadoDescription(props.row.estado));
</script>

<template>
  <div class="flex flex-wrap items-center gap-1.5">
    <InfoTooltip :heading="getEstadoLabel(row.estado)" :text="estadoTooltip">
      <span
        role="button"
        tabindex="0"
        :aria-label="`${getEstadoLabel(row.estado)}. ${estadoTooltip}`"
        :class="[
          'inline-flex cursor-help rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          getEstadoColor(row.estado),
        ]"
      >
        {{ getEstadoLabel(row.estado) }}
      </span>
    </InfoTooltip>
    <InfoTooltip v-if="row.retrasado" heading="Retrasado" :text="RETRASADO_DESCRIPTION">
      <span
        role="button"
        tabindex="0"
        :aria-label="`Retrasado. ${RETRASADO_DESCRIPTION}`"
        class="inline-flex cursor-help items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset bg-destructive/15 text-destructive ring-destructive/30 dark:bg-destructive/25 dark:text-destructive-foreground dark:ring-destructive/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <AlertTriangle class="h-3 w-3 shrink-0" aria-hidden="true" />
        Retrasado
      </span>
    </InfoTooltip>
  </div>
</template>
