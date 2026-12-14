<script setup lang="ts">
import { computed } from "vue";
import type { PedidoHistorialListItemDto } from "@/types/orders/orderHistoryDto";
import { getOrderDetailRoute } from "@/utils/orderDisplay";

const props = defineProps<{
  row: PedidoHistorialListItemDto;
  value: unknown;
}>();

const nombre = computed(() => props.row.nombre?.trim() || "Pedido");
const to = computed(() => getOrderDetailRoute(props.row));
</script>

<template>
  <router-link
    :to="to"
    :aria-label="`Ver detalle del pedido #${row.id} — ${nombre}`"
    class="inline-flex min-h-9 items-center justify-center gap-1 whitespace-nowrap rounded-md border border-brand-border bg-card px-3 py-1.5 text-xs font-medium text-brand-ink shadow-xs transition-colors hover:bg-brand-cta hover:text-brand-cta-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
  >
    Ver detalle
  </router-link>
</template>
