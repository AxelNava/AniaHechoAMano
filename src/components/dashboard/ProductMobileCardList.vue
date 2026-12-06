<script setup lang="ts">
import { History, Pencil, ShoppingBag } from "lucide-vue-next";
import {
  DEFAULT_PRODUCT_THUMBNAIL,
  formatProductPrice,
  resolveProductThumbnail,
  type ProductTableRow,
} from "./product-table-cells/productCellFormatters";

defineProps<{
  products: ProductTableRow[];
}>();

const handleImageError = (event: Event) => {
  const target = event.target as HTMLImageElement | null;
  if (target && target.src !== DEFAULT_PRODUCT_THUMBNAIL) {
    target.src = DEFAULT_PRODUCT_THUMBNAIL;
  }
};
</script>

<template>
  <ul class="divide-y divide-border md:hidden" aria-label="Listado de productos">
    <li v-for="product in products" :key="product.id" class="p-4">
      <div class="flex items-start gap-3">
        <img
          :src="resolveProductThumbnail(product)"
          alt=""
          loading="lazy"
          class="h-12 w-12 shrink-0 rounded-lg border border-border object-cover bg-muted"
          @error="handleImageError"
        />

        <div class="min-w-0 flex-1">
          <div class="flex items-start justify-between gap-2">
            <h2 class="line-clamp-2 break-words text-base font-semibold text-foreground">
              {{ product.nombre }}
            </h2>
            <span
              :class="[
                'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                product.activo
                  ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-muted text-muted-foreground',
              ]"
            >
              <span
                :class="[
                  'h-1.5 w-1.5 rounded-full',
                  product.activo ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-muted-foreground/60',
                ]"
                aria-hidden="true"
              />
              {{ product.activo ? "Activo" : "Inactivo" }}
            </span>
          </div>

          <p class="mt-1 line-clamp-2 text-sm text-muted-foreground">
            {{ product.descripcion || "Sin descripción" }}
          </p>

          <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span
                v-if="product.categoriaNombre"
                class="inline-flex items-center rounded-md bg-brand-surface/75 px-2 py-0.5 text-xs font-medium text-brand-ink ring-1 ring-inset ring-brand-border/60"
              >
                {{ product.categoriaNombre }}
              </span>
              <span
                v-if="product.permite_modificaciones"
                class="inline-flex items-center rounded-md border border-border px-2 py-0.5 text-xs font-medium text-muted-foreground"
              >
                Modificable
              </span>
            </div>

            <span class="text-base font-semibold tabular-nums text-foreground">
              {{ formatProductPrice(product.precio_base) }}
            </span>
          </div>
        </div>
      </div>

      <div class="mt-3 grid grid-cols-2 gap-2">
        <router-link
          :to="`/admin/products/edit/${product.id}`"
          :aria-label="`Editar ${product.nombre}`"
          class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-brand-border bg-brand-surface px-3 py-2 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Pencil class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Editar</span>
        </router-link>

        <router-link
          :to="`/admin/products/${product.id}/orders`"
          :aria-label="`Historial de ${product.nombre}`"
          class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <History class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Historial</span>
        </router-link>

        <router-link
          :to="`/admin/products/${product.id}/orders/new`"
          :aria-label="`Registrar pedido de ${product.nombre}`"
          class="col-span-2 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ShoppingBag class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Registrar pedido</span>
        </router-link>
      </div>
    </li>
  </ul>
</template>
