<script setup lang="ts">
import type { ComponenteDto } from "@/types/products/ComponenteDto";
import { formatComponentTipo } from "./componentCellFormatters";

defineProps<{
  row: ComponenteDto;
  value: unknown;
}>();
</script>

<template>
  <span class="whitespace-nowrap text-sm text-foreground">
    {{ formatComponentTipo(row.tipo) }}
  </span>
</template>
