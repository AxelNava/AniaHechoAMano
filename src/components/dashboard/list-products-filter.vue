<script setup lang="ts">
import { computed, ref } from "vue";
import { Filter, Search, X } from "lucide-vue-next";
import type { ProductListQueryDto } from "@/types/orders/orderHistoryDto";

export type ProductFilters = Pick<ProductListQueryDto, "search" | "categoria_id" | "activo">;

const props = defineProps<{
  categories?: Array<{ id: number; nombre: string }>;
  loading?: boolean;
  initialFilters?: ProductFilters;
}>();

const emit = defineEmits<{
  search: [filters: ProductFilters];
}>();

const searchText = ref(props.initialFilters?.search ?? "");
const appliedSearch = ref(props.initialFilters?.search ?? "");
const categoriaId = ref(
  props.initialFilters?.categoria_id !== undefined ? String(props.initialFilters.categoria_id) : "",
);
const activo = ref(
  props.initialFilters?.activo !== undefined ? String(props.initialFilters.activo) : "",
);
const showFilters = ref(false);

const activeFilterCount = computed(() => {
  let count = 0;
  if (categoriaId.value !== "") count += 1;
  if (activo.value !== "") count += 1;
  return count;
});

const selectedCategoryName = computed(() => {
  if (!categoriaId.value) return null;
  const match = props.categories?.find((cat) => String(cat.id) === categoriaId.value);
  return match?.nombre ?? `Categoría #${categoriaId.value}`;
});

const activeChips = computed(() => {
  const chips: Array<{ key: "search" | "categoria" | "activo"; label: string }> = [];
  if (appliedSearch.value) {
    chips.push({ key: "search", label: `Búsqueda: "${appliedSearch.value}"` });
  }
  if (selectedCategoryName.value) {
    chips.push({ key: "categoria", label: `Categoría: ${selectedCategoryName.value}` });
  }
  if (activo.value !== "") {
    chips.push({
      key: "activo",
      label: `Estado: ${activo.value === "true" ? "Activo" : "Inactivo"}`,
    });
  }
  return chips;
});

const emitFilters = (searchValue: string) => {
  emit("search", {
    search: searchValue || undefined,
    categoria_id: categoriaId.value === "" ? undefined : Number(categoriaId.value),
    activo: activo.value === "" ? undefined : activo.value === "true",
  });
};

const submit = () => {
  const trimmed = searchText.value.trim();
  appliedSearch.value = trimmed;
  emitFilters(trimmed);
};

const handleSelectChange = () => {
  const trimmed = searchText.value.trim();
  appliedSearch.value = trimmed;
  emitFilters(trimmed);
};

const clearSearch = () => {
  searchText.value = "";
  if (appliedSearch.value !== "") {
    appliedSearch.value = "";
    emitFilters("");
  }
};

const removeChip = (key: "search" | "categoria" | "activo") => {
  if (key === "search") {
    searchText.value = "";
    appliedSearch.value = "";
  }
  if (key === "categoria") categoriaId.value = "";
  if (key === "activo") activo.value = "";
  emitFilters(appliedSearch.value);
};

const clearFilters = () => {
  categoriaId.value = "";
  activo.value = "";
  emitFilters(appliedSearch.value);
};

const clearAll = () => {
  searchText.value = "";
  appliedSearch.value = "";
  categoriaId.value = "";
  activo.value = "";
  emitFilters("");
};

defineExpose({ clearAll });

const selectClass =
  "min-h-11 sm:min-h-10 rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/30";
</script>

<template>
  <section class="mb-5" aria-label="Filtros de productos">
    <div class="flex flex-col gap-2.5 sm:flex-row sm:items-center">
      <div class="relative flex-1">
        <label for="productSearch" class="sr-only">Buscar productos</label>
        <div class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
          <Search class="h-4 w-4 text-text-page2 dark:text-muted-foreground" aria-hidden="true" />
        </div>
        <input
          id="productSearch"
          v-model="searchText"
          type="search"
          placeholder="Buscar por nombre o descripción..."
          class="block min-h-11 w-full rounded-md border border-border bg-card py-2 pl-10 pr-11 text-sm text-foreground placeholder:text-text-page2 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/30 sm:min-h-10 dark:placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
          @keyup.enter="submit"
        />
        <button
          v-if="searchText.length > 0"
          type="button"
          aria-label="Limpiar búsqueda"
          class="absolute inset-y-0 right-0 inline-flex min-w-11 items-center justify-center rounded-r-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-w-9"
          @click="clearSearch"
        >
          <X class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          :aria-expanded="showFilters"
          aria-controls="products-filter-panel"
          class="relative inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-10 sm:flex-none md:hidden"
          @click="showFilters = !showFilters"
        >
          <Filter class="h-4 w-4" aria-hidden="true" />
          <span>Filtros</span>
          <span
            v-if="activeFilterCount > 0"
            class="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-cta px-1.5 text-xs font-semibold text-white"
          >
            {{ activeFilterCount }}
          </span>
        </button>

        <button
          type="button"
          :disabled="loading"
          class="inline-flex min-h-11 flex-1 items-center justify-center rounded-md border border-brand-border bg-brand-surface px-4 py-2 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-10 sm:flex-none"
          @click="submit"
        >
          {{ loading ? "Buscando..." : "Buscar" }}
        </button>
      </div>
    </div>

    <div
      id="products-filter-panel"
      :class="[
        'mt-3 rounded-xl border border-border bg-card p-4 md:p-3.5',
        showFilters ? 'block' : 'hidden md:block',
      ]"
    >
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 md:flex md:flex-wrap md:items-end md:gap-4">
        <div class="flex flex-col gap-1.5 md:min-w-56">
          <label
            for="categoryFilter"
            class="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            Categoría
          </label>
          <select
            id="categoryFilter"
            v-model="categoriaId"
            :class="selectClass"
            @change="handleSelectChange"
          >
            <option value="">Todas las categorías</option>
            <option v-for="cat in categories" :key="cat.id" :value="String(cat.id)">
              {{ cat.nombre }}
            </option>
          </select>
        </div>

        <div class="flex flex-col gap-1.5 md:min-w-44">
          <label
            for="activeFilter"
            class="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            Estado
          </label>
          <select
            id="activeFilter"
            v-model="activo"
            :class="selectClass"
            @change="handleSelectChange"
          >
            <option value="">Todos los estados</option>
            <option value="true">Activo</option>
            <option value="false">Inactivo</option>
          </select>
        </div>

        <div v-if="activeFilterCount > 0" class="flex justify-end sm:col-span-2 md:ml-auto">
          <button
            type="button"
            class="inline-flex min-h-11 items-center gap-1 rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"
            @click="clearFilters"
          >
            <X class="h-4 w-4" aria-hidden="true" />
            Limpiar filtros
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="activeChips.length > 0"
      class="mt-3 flex flex-wrap items-center gap-2"
      aria-label="Filtros activos"
    >
      <span
        v-for="chip in activeChips"
        :key="chip.key"
        class="inline-flex items-center gap-1 rounded-full bg-brand-surface/75 pl-3 pr-0.5 text-xs font-medium text-brand-ink ring-1 ring-inset ring-brand-border/70 sm:py-0.5 sm:pr-1"
      >
        <span>{{ chip.label }}</span>
        <button
          type="button"
          :aria-label="`Quitar ${chip.label}`"
          class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full transition-colors hover:bg-brand-ink/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8 sm:min-w-8"
          @click="removeChip(chip.key)"
        >
          <X class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </span>

      <button
        type="button"
        class="inline-flex min-h-11 items-center rounded-md px-2.5 text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
        @click="clearAll"
      >
        Limpiar todo
      </button>
    </div>
  </section>
</template>

<style scoped></style>
