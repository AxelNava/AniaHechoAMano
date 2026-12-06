<script setup lang="ts">
import type { ProductDto } from "@/types/products/ProductDto";
import { formatProductPrice } from "./productCellFormatters";

defineProps<{
  row: ProductDto;
  value: unknown;
}>();
</script>

<template>
  <span class="whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">
    {{ formatProductPrice(row.precio_base) }}
  </span>
</template>
