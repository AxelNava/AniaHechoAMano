<script setup lang="ts">
import { Clock, Pencil } from "lucide-vue-next";
import {
  formatComponentTipo,
  isComponentActive,
  type ComponentTableRow,
} from "./component-table-cells/componentCellFormatters";

defineProps<{
  components: ComponentTableRow[];
}>();
</script>

<template>
  <ul class="divide-y divide-border md:hidden" aria-label="Listado de componentes">
    <li v-for="component in components" :key="component.id" class="p-4">
      <div class="flex items-start justify-between gap-2">
        <h2 class="line-clamp-2 break-words text-base font-semibold text-foreground">
          {{ component.nombre }}
        </h2>
        <span
          :class="[
            'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
            isComponentActive(component)
              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'bg-muted text-muted-foreground',
          ]"
        >
          <span
            :class="[
              'h-1.5 w-1.5 rounded-full',
              isComponentActive(component)
                ? 'bg-emerald-600 dark:bg-emerald-400'
                : 'bg-muted-foreground/60',
            ]"
            aria-hidden="true"
          />
          {{ isComponentActive(component) ? "Activo" : "Inactivo" }}
        </span>
      </div>

      <p class="mt-1 line-clamp-2 break-words text-sm text-muted-foreground">
        {{ component.descripcion || "Sin descripción" }}
      </p>

      <div class="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span
          class="inline-flex items-center rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs font-medium text-foreground"
        >
          {{ formatComponentTipo(component.tipo) }}
        </span>
        <span
          class="inline-flex items-center rounded-md border border-border px-2 py-0.5 text-xs font-medium text-muted-foreground"
        >
          Unidad: {{ component.unidad_medida }}
        </span>
        <span
          v-if="component.requiere_pedido_previo"
          class="inline-flex items-center gap-1 rounded-md bg-brand-surface/75 px-2 py-0.5 text-xs font-medium text-brand-ink ring-1 ring-inset ring-brand-border/60"
        >
          <Clock class="h-3 w-3" aria-hidden="true" />
          Pedido previo
        </span>
      </div>

      <div class="mt-3">
        <router-link
          :to="`/admin/components/edit/${component.id}`"
          :aria-label="`Editar ${component.nombre}`"
          class="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md border border-brand-border bg-brand-surface px-3 py-2 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Pencil class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Editar</span>
        </router-link>
      </div>
    </li>
  </ul>
</template>
