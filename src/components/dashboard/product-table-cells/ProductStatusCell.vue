<script setup lang="ts">
import type { ProductDto } from "@/types/products/ProductDto";

defineProps<{
  row: ProductDto;
  value: unknown;
}>();
</script>

<template>
  <span
    :class="[
      'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium',
      row.activo
        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
        : 'bg-muted text-muted-foreground',
    ]"
  >
    <span
      :class="[
        'h-1.5 w-1.5 rounded-full',
        row.activo ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-muted-foreground/60',
      ]"
      aria-hidden="true"
    />
    {{ row.activo ? "Activo" : "Inactivo" }}
  </span>
</template>
