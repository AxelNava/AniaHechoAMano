<script setup lang="ts">
import type { ComponenteDto } from "@/types/products/ComponenteDto";

defineProps<{
  row: ComponenteDto;
  value: unknown;
}>();
</script>

<template>
  <div class="inline-flex flex-nowrap items-center justify-end gap-1.5">
    <router-link
      :to="`/admin/components/edit/${row.id}`"
      :aria-label="`Editar ${row.nombre}`"
      class="inline-flex min-h-9 items-center whitespace-nowrap rounded-md border border-brand-border bg-brand-surface px-3 py-1.5 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      Editar
    </router-link>
  </div>
</template>
