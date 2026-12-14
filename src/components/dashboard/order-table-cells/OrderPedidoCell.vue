<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ImageOff } from "lucide-vue-next";
import type { PedidoHistorialListItemDto } from "@/types/orders/orderHistoryDto";
import {
  getOrderDetailRoute,
  getPedidoEsTemplate,
  getPedidoImagenUrl,
} from "@/utils/orderDisplay";

const props = defineProps<{
  row: PedidoHistorialListItemDto;
  value: unknown;
}>();

const imagen = computed(() => getPedidoImagenUrl(props.row));
const esTemplate = computed(() => getPedidoEsTemplate(props.row));
const nombre = computed(() => props.row.nombre?.trim() || "Pedido");
const referencia = computed(() => props.row.referencia_publica?.trim() || "");
const detailRoute = computed(() => getOrderDetailRoute(props.row));

const imageFailed = ref(false);
watch(imagen, () => {
  imageFailed.value = false;
});
</script>

<template>
  <div class="flex items-center gap-3 min-w-0">
    <div
      class="relative h-14 w-14 shrink-0 overflow-hidden rounded-md border border-border bg-brand-surface/50"
    >
      <img
        v-if="imagen && !imageFailed"
        :src="imagen"
        :alt="`Imagen del pedido #${row.id}: ${nombre}`"
        class="h-full w-full object-cover"
        loading="lazy"
        @error="imageFailed = true"
      />
      <div
        v-else
        class="flex h-full w-full items-center justify-center text-muted-foreground"
      >
        <ImageOff class="h-4 w-4" aria-hidden="true" />
        <span class="sr-only">Sin imagen</span>
      </div>
    </div>
    <div class="min-w-0 max-w-[14rem]">
      <router-link
        :to="detailRoute"
        :title="nombre"
        class="block truncate font-semibold text-foreground transition-colors hover:text-brand-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xs"
      >
        {{ nombre }}
      </router-link>
      <div class="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
        <span class="font-mono tabular-nums">#{{ row.id }}</span>
        <span v-if="referencia" class="truncate font-mono text-brand-ink" :title="referencia">
          · {{ referencia }}
        </span>
        <span
          v-if="esTemplate"
          class="inline-flex items-center rounded bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground"
        >
          Catálogo
          <span class="sr-only">(imagen de referencia del producto)</span>
        </span>
      </div>
    </div>
  </div>
</template>
