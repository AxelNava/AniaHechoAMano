<script setup lang="ts">
import type { ComponenteDto } from "@/types/products/ComponenteDto";

defineProps<{
  row: ComponenteDto;
  value: unknown;
}>();
</script>

<template>
  <span class="break-words text-sm text-muted-foreground">{{ row.unidad_medida }}</span>
</template>
