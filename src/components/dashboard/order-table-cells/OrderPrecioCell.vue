<script setup lang="ts">
import { computed } from "vue";
import type { PedidoHistorialListItemDto } from "@/types/orders/orderHistoryDto";
import { formatCurrency, getAnticipoResumen } from "@/utils/orderDisplay";

const props = defineProps<{
  row: PedidoHistorialListItemDto;
  value: unknown;
}>();

const anticipo = computed(() => getAnticipoResumen(props.row));
</script>

<template>
  <div class="inline-flex flex-col items-end gap-0.5 tabular-nums">
    <span class="font-semibold text-foreground">
      {{ formatCurrency(row.precio_final_total) }}
    </span>
    <span
      v-if="anticipo"
      :class="[
        'text-xs font-medium',
        anticipo.tone === 'paid'
          ? 'text-success-foreground'
          : anticipo.tone === 'pending'
            ? 'text-warning-foreground'
            : 'text-muted-foreground',
      ]"
    >
      {{ anticipo.label }}
    </span>
  </div>
</template>
