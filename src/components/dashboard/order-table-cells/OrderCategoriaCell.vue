<script setup lang="ts">
import type { PedidoHistorialListItemDto } from "@/types/orders/orderHistoryDto";

defineProps<{
  row: PedidoHistorialListItemDto;
  value: unknown;
}>();
</script>

<template>
  <span class="text-sm text-muted-foreground">{{ row.categoria || "—" }}</span>
</template>
