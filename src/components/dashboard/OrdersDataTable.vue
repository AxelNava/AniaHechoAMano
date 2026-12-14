<script setup lang="ts">
import { computed } from "vue";
import { DataTable, DataTableColumn } from "@/components/ui";
import type { DataTableSort } from "@/components/ui/data-table/types";
import OrderPedidoCell from "@/components/dashboard/order-table-cells/OrderPedidoCell.vue";
import OrderClienteCell from "@/components/dashboard/order-table-cells/OrderClienteCell.vue";
import OrderCategoriaCell from "@/components/dashboard/order-table-cells/OrderCategoriaCell.vue";
import OrderEntregaCell from "@/components/dashboard/order-table-cells/OrderEntregaCell.vue";
import OrderPrecioCell from "@/components/dashboard/order-table-cells/OrderPrecioCell.vue";
import OrderEstadoCell from "@/components/dashboard/order-table-cells/OrderEstadoCell.vue";
import OrderDetalleCell from "@/components/dashboard/order-table-cells/OrderDetalleCell.vue";
import type { PedidoHistorialListItemDto } from "@/types/orders/orderHistoryDto";

const props = withDefaults(
  defineProps<{
    rows: PedidoHistorialListItemDto[];
    emptyMessage?: string;
    ariaLabel?: string;
    sortable?: boolean;
    hideCategory?: boolean;
  }>(),
  {
    emptyMessage: "No hay pedidos",
    ariaLabel: undefined,
    sortable: false,
    hideCategory: false,
  },
);

const sort = defineModel<DataTableSort | null>("sort", { default: null });

defineSlots<{
  toolbar?: () => unknown;
}>();

// DataTable exige `TRow extends Record<string, unknown>`; las interfaces no
// cumplen ese constraint, así que intersectamos para satisfacerlo.
type OrderRow = PedidoHistorialListItemDto & Record<string, unknown>;
const rows = computed(() => props.rows as OrderRow[]);
</script>

<template>
  <div class="hidden md:block">
    <DataTable
      v-model:sort="sort"
      :rows="rows"
      :row-key="(row) => row.id"
      :empty-message="emptyMessage"
      :aria-label="ariaLabel"
      table-class="lg:table-fixed"
    >
      <template v-if="$slots.toolbar" #toolbar>
        <slot name="toolbar" />
      </template>

      <DataTableColumn
        label="Pedido"
        :accessor="(row) => row.id"
        :sortable="sortable"
        sort-key="id"
        :header-class="hideCategory ? 'lg:w-[30%]' : 'lg:w-[25%]'"
        :cell-component="OrderPedidoCell"
      />
      <DataTableColumn
        label="Cliente"
        prop="cliente_nombre"
        :sortable="sortable"
        sort-key="cliente_nombre"
        :header-class="hideCategory ? 'lg:w-[19%]' : 'lg:w-[14%]'"
        :cell-component="OrderClienteCell"
      />
      <DataTableColumn
        v-if="!hideCategory"
        label="Categoría"
        prop="categoria"
        header-class="lg:w-[10%]"
        :cell-component="OrderCategoriaCell"
      />
      <DataTableColumn
        label="Entrega"
        prop="fecha_entrega_acordada"
        :sortable="sortable"
        sort-key="fecha_entrega_acordada"
        header-class="lg:w-[16%]"
        :cell-component="OrderEntregaCell"
      />
      <DataTableColumn
        label="Precio"
        prop="precio_final_total"
        :sortable="sortable"
        sort-key="precio_final_total"
        header-class="text-right lg:w-[12%]"
        cell-class="text-right"
        :cell-component="OrderPrecioCell"
      />
      <DataTableColumn
        label="Estado"
        prop="estado"
        :sortable="sortable"
        sort-key="estado"
        header-class="lg:w-[12%]"
        :cell-component="OrderEstadoCell"
      />
      <DataTableColumn
        label="Detalle"
        :accessor="(row) => row.id"
        header-class="text-right lg:w-[11%]"
        cell-class="text-right"
        :cell-component="OrderDetalleCell"
      />
    </DataTable>
  </div>

  <!-- Vista compacta en tarjetas para pantallas móviles (< md) -->
  <div class="md:hidden">
    <div
      v-if="$slots.toolbar"
      class="flex items-center justify-end gap-2 border-b border-border bg-muted/50 px-4 py-3"
    >
      <slot name="toolbar" />
    </div>

    <p v-if="props.rows.length === 0" class="px-4 py-8 text-center text-sm text-muted-foreground">
      {{ emptyMessage }}
    </p>

    <ul v-else :aria-label="ariaLabel" class="divide-y divide-border bg-card">
      <li v-for="row in props.rows" :key="row.id" class="space-y-3 p-4">
        <div class="flex items-start justify-between gap-3">
          <OrderPedidoCell :row="row" :value="row.id" />
          <OrderPrecioCell :row="row" :value="row.precio_final_total" />
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
          <div class="min-w-0">
            <OrderClienteCell :row="row" :value="row.cliente_nombre" />
            <div v-if="!hideCategory && row.categoria" class="mt-0.5">
              <OrderCategoriaCell :row="row" :value="row.categoria" />
            </div>
          </div>
          <OrderEntregaCell :row="row" :value="row.fecha_entrega_acordada" />
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
          <OrderEstadoCell :row="row" :value="row.estado" />
          <OrderDetalleCell :row="row" :value="row.id" />
        </div>
      </li>
    </ul>
  </div>
</template>
