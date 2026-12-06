<script setup lang="ts">
import type { ProductDto } from "@/types/products/ProductDto";

defineProps<{
  row: ProductDto;
  value: unknown;
}>();
</script>

<template>
  <div class="inline-flex flex-nowrap items-center justify-end gap-1.5">
    <router-link
      :to="`/admin/products/edit/${row.id}`"
      :aria-label="`Editar ${row.nombre}`"
      class="inline-flex min-h-9 items-center whitespace-nowrap rounded-md border border-brand-border bg-brand-surface px-3 py-1.5 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      Editar
    </router-link>
    <router-link
      :to="`/admin/products/${row.id}/orders`"
      :aria-label="`Ver historial de ${row.nombre}`"
      class="inline-flex min-h-9 items-center whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      Historial
    </router-link>
    <router-link
      :to="`/admin/products/${row.id}/orders/new`"
      :aria-label="`Registrar pedido de ${row.nombre}`"
      class="inline-flex min-h-9 items-center whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      Registrar pedido
    </router-link>
  </div>
</template>
