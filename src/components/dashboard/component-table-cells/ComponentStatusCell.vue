<script setup lang="ts">
import type { ComponenteDto } from "@/types/products/ComponenteDto";
import { isComponentActive } from "./componentCellFormatters";

defineProps<{
  row: ComponenteDto;
  value: unknown;
}>();
</script>

<template>
  <span
    :class="[
      'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium',
      isComponentActive(row)
        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
        : 'bg-muted text-muted-foreground',
    ]"
  >
    <span
      :class="[
        'h-1.5 w-1.5 rounded-full',
        isComponentActive(row) ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-muted-foreground/60',
      ]"
      aria-hidden="true"
    />
    {{ isComponentActive(row) ? "Activo" : "Inactivo" }}
  </span>
</template>
