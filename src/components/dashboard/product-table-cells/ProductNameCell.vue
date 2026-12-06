<script setup lang="ts">
import {
  DEFAULT_PRODUCT_THUMBNAIL,
  resolveProductThumbnail,
  type ProductTableRow,
} from "./productCellFormatters";

defineProps<{
  row: ProductTableRow;
  value: unknown;
}>();

const handleImageError = (event: Event) => {
  const target = event.target as HTMLImageElement | null;
  if (target && target.src !== DEFAULT_PRODUCT_THUMBNAIL) {
    target.src = DEFAULT_PRODUCT_THUMBNAIL;
  }
};
</script>

<template>
  <div class="flex min-w-64 items-start gap-3">
    <img
      :src="resolveProductThumbnail(row)"
      alt=""
      loading="lazy"
      class="h-10 w-10 shrink-0 rounded-md border border-border bg-muted object-cover"
      @error="handleImageError"
    />
    <div class="min-w-0 flex-1">
      <div class="flex flex-wrap items-center gap-1.5">
        <router-link
          :to="`/admin/products/edit/${row.id}`"
          class="rounded font-medium text-foreground underline-offset-4 transition-colors hover:text-brand-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {{ row.nombre }}
        </router-link>
        <span
          v-if="row.categoriaNombre"
          class="inline-flex items-center rounded-md bg-brand-surface/75 px-2 py-0.5 text-xs font-medium text-brand-ink ring-1 ring-inset ring-brand-border/60"
        >
          {{ row.categoriaNombre }}
        </span>
        <span
          v-if="row.permite_modificaciones"
          class="inline-flex items-center rounded-md border border-border px-1.5 py-0.5 text-xs font-medium text-muted-foreground"
        >
          Modificable
        </span>
      </div>
      <p class="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
        {{ row.descripcion || "Sin descripción" }}
      </p>
    </div>
  </div>
</template>
