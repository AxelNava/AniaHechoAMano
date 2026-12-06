<script setup lang="ts">
import { Clock } from "lucide-vue-next";
import type { ComponenteDto } from "@/types/products/ComponenteDto";

defineProps<{
  row: ComponenteDto;
  value: unknown;
}>();
</script>

<template>
  <div class="min-w-0 max-w-md">
    <div class="flex flex-wrap items-center gap-2">
      <p class="break-words font-medium text-foreground">{{ row.nombre }}</p>
      <span
        v-if="row.requiere_pedido_previo"
        class="inline-flex shrink-0 items-center gap-1 rounded-md bg-brand-surface/75 px-2 py-0.5 text-xs font-medium text-brand-ink ring-1 ring-inset ring-brand-border/60"
      >
        <Clock class="h-3 w-3" aria-hidden="true" />
        Pedido previo
      </span>
    </div>
    <p class="mt-0.5 line-clamp-2 break-words text-sm text-muted-foreground">
      {{ row.descripcion || "Sin descripción" }}
    </p>
  </div>
</template>
