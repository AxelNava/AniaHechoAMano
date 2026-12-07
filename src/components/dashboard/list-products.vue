<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter, type LocationQuery, type LocationQueryRaw } from "vue-router";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  Sparkles,
  Upload,
} from "lucide-vue-next";
import ListProductsFilter, {
  type ProductFilters,
} from "@/components/dashboard/list-products-filter.vue";
import ProductMobileCardList from "@/components/dashboard/ProductMobileCardList.vue";
import ProductActionsCell from "@/components/dashboard/product-table-cells/ProductActionsCell.vue";
import ProductNameCell from "@/components/dashboard/product-table-cells/ProductNameCell.vue";
import ProductPriceCell from "@/components/dashboard/product-table-cells/ProductPriceCell.vue";
import ProductStatusCell from "@/components/dashboard/product-table-cells/ProductStatusCell.vue";
import type { ProductTableRow } from "@/components/dashboard/product-table-cells/productCellFormatters";
import { DataTable, DataTableColumn, type DataTableSort } from "@/components/ui";
import { CategoriesApi } from "@/services/categories/categoriesApi";
import { ProductApi } from "@/services/products/productApi";
import type { ProductDto } from "@/types/products/ProductDto";

const PAGE_SIZE = 20;
const ALLOWED_SORT_KEYS = new Set(["nombre", "precio_base"]);

const route = useRoute();
const router = useRouter();

const readSingleQueryValue = (value: LocationQuery[string]): string | undefined => {
  if (Array.isArray(value)) {
    const first = value.find((item) => typeof item === "string" && item.trim().length > 0);
    return first?.trim();
  }
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
};

const parseInitialQuery = (query: LocationQuery) => {
  const filters: ProductFilters = {};
  const search = readSingleQueryValue(query.search);
  if (search) filters.search = search;

  const rawCategory = readSingleQueryValue(query.categoria_id);
  if (rawCategory) {
    const parsedCategory = Number(rawCategory);
    if (Number.isInteger(parsedCategory) && parsedCategory > 0) {
      filters.categoria_id = parsedCategory;
    }
  }

  const rawActivo = readSingleQueryValue(query.activo);
  if (rawActivo === "true") filters.activo = true;
  if (rawActivo === "false") filters.activo = false;

  let initialSort: DataTableSort | null = null;
  const rawSort = readSingleQueryValue(query.sort);
  if (rawSort) {
    const [key, direction] = rawSort.split(":");
    if (
      key &&
      ALLOWED_SORT_KEYS.has(key) &&
      (direction === "asc" || direction === "desc")
    ) {
      initialSort = { key, direction };
    }
  }

  let initialPage = 1;
  const rawPage = readSingleQueryValue(query.page);
  if (rawPage) {
    const parsedPage = Number(rawPage);
    if (Number.isInteger(parsedPage) && parsedPage > 0) {
      initialPage = parsedPage;
    }
  }

  return { filters, initialSort, initialPage };
};

const initialState = parseInitialQuery(route.query);

const products = ref<ProductDto[]>([]);
const categories = ref<Array<{ id: number; nombre: string }>>([]);
const categoriesError = ref(false);
const loading = ref(true);
const refreshing = ref(false);
const searching = ref(false);
const errorMessage = ref<string | null>(null);
const statusAnnouncement = ref("");
const activeFilters = ref<ProductFilters>(initialState.filters);
const sort = ref<DataTableSort | null>(initialState.initialSort);
const currentPage = ref(initialState.initialPage);
const totalItems = ref(0);
const totalPages = ref(1);
const filterRef = ref<InstanceType<typeof ListProductsFilter> | null>(null);

const productApi = new ProductApi();
const categoriesApi = new CategoriesApi();

const categoryNameById = computed(() => {
  const map = new Map<number, string>();
  for (const cat of categories.value) {
    map.set(cat.id, cat.nombre);
  }
  return map;
});

const enrichedProducts = computed<ProductTableRow[]>(() =>
  products.value.map((product) => ({
    ...product,
    categoriaNombre: categoryNameById.value.get(product.categoria_id),
  })),
);

const hasActiveFilters = computed(
  () =>
    Boolean(activeFilters.value.search) ||
    activeFilters.value.categoria_id !== undefined ||
    activeFilters.value.activo !== undefined,
);

const sortQuery = computed(() =>
  sort.value ? `${sort.value.key}:${sort.value.direction}` : undefined,
);

const buildRouteQuery = (): LocationQueryRaw => {
  const next: LocationQueryRaw = {};
  if (activeFilters.value.search) next.search = activeFilters.value.search;
  if (activeFilters.value.categoria_id !== undefined) {
    next.categoria_id = String(activeFilters.value.categoria_id);
  }
  if (activeFilters.value.activo !== undefined) {
    next.activo = String(activeFilters.value.activo);
  }
  if (sortQuery.value) next.sort = sortQuery.value;
  if (currentPage.value > 1) next.page = String(currentPage.value);
  return next;
};

const syncRouteQuery = () => {
  const next = buildRouteQuery();
  const keys = new Set([...Object.keys(route.query), ...Object.keys(next)]);
  let changed = false;
  for (const key of keys) {
    const currentVal = readSingleQueryValue(route.query[key]);
    const nextVal = typeof next[key] === "string" ? next[key] : undefined;
    if (currentVal !== nextVal) {
      changed = true;
      break;
    }
  }
  if (changed) {
    void router.replace({ query: next });
  }
};

const mobileSortValue = computed({
  get: () => {
    if (!sort.value) return "";
    return `${sort.value.key}:${sort.value.direction}`;
  },
  set: (value: string) => {
    if (!value) {
      sort.value = null;
      return;
    }
    const [key, direction] = value.split(":");
    if (key && ALLOWED_SORT_KEYS.has(key) && (direction === "asc" || direction === "desc")) {
      sort.value = { key, direction };
    }
  },
});

const rangeStart = computed(() =>
  totalItems.value === 0 ? 0 : (currentPage.value - 1) * PAGE_SIZE + 1,
);
const rangeEnd = computed(() =>
  Math.min(currentPage.value * PAGE_SIZE, totalItems.value),
);

const summaryLabel = computed(() => {
  if (loading.value) return "Cargando catálogo...";
  if (errorMessage.value) return "Error al cargar el catálogo";
  if (totalItems.value === 0) {
    return hasActiveFilters.value ? "0 resultados" : "Sin productos registrados";
  }
  return totalItems.value === 1 ? "1 producto" : `${totalItems.value} productos`;
});

const describeSort = (value: DataTableSort | null): string => {
  if (!value) return "Orden restablecido al predeterminado.";
  if (value.key === "nombre") {
    return value.direction === "asc"
      ? "Catálogo ordenado por nombre de A a Z."
      : "Catálogo ordenado por nombre de Z a A.";
  }
  return value.direction === "asc"
    ? "Catálogo ordenado por precio base de menor a mayor."
    : "Catálogo ordenado por precio base de mayor a menor.";
};

const fetchProducts = async (retriedOutOfRange = false): Promise<void> => {
  errorMessage.value = null;
  try {
    const response = await productApi.getProductsPaginated({
      page: currentPage.value,
      limit: PAGE_SIZE,
      ...activeFilters.value,
      sort: sortQuery.value,
    });
    const nextTotalPages = Math.max(1, response.meta?.total_pages ?? 1);
    totalPages.value = nextTotalPages;
    if (currentPage.value > nextTotalPages && !retriedOutOfRange) {
      currentPage.value = nextTotalPages;
      syncRouteQuery();
      await fetchProducts(true);
      return;
    }
    products.value = response.data;
    totalItems.value = response.meta?.total ?? response.data.length;
  } catch (error) {
    products.value = [];
    totalItems.value = 0;
    totalPages.value = 1;
    errorMessage.value =
      "No pudimos cargar los productos. Verifica tu conexión o intenta de nuevo.";
    console.error("Error fetching products:", error);
  }
};

watch(sort, async (nextSort) => {
  currentPage.value = 1;
  syncRouteQuery();
  searching.value = true;
  try {
    await fetchProducts();
    if (!errorMessage.value) {
      statusAnnouncement.value = describeSort(nextSort);
    }
  } finally {
    searching.value = false;
  }
});

const handleSearch = async (filters: ProductFilters) => {
  activeFilters.value = filters;
  currentPage.value = 1;
  syncRouteQuery();
  searching.value = true;
  try {
    await fetchProducts();
  } finally {
    searching.value = false;
  }
};

const goToPage = async (page: number) => {
  const clamped = Math.min(Math.max(1, page), totalPages.value);
  if (clamped === currentPage.value) return;
  currentPage.value = clamped;
  syncRouteQuery();
  searching.value = true;
  try {
    await fetchProducts();
  } finally {
    searching.value = false;
  }
};

const fetchCategories = async () => {
  categoriesError.value = false;
  try {
    categories.value = await categoriesApi.getCategories();
  } catch (error) {
    categories.value = [];
    categoriesError.value = true;
    console.error("Error fetching categories:", error);
  }
};

const refreshTable = async () => {
  try {
    refreshing.value = true;
    await Promise.all([fetchCategories(), fetchProducts()]);
    if (!errorMessage.value) {
      statusAnnouncement.value = `Catálogo actualizado: ${summaryLabel.value}.`;
    }
  } finally {
    refreshing.value = false;
  }
};

const resetAllFilters = () => {
  if (filterRef.value) {
    filterRef.value.clearAll();
    return;
  }
  void handleSearch({});
};

onMounted(async () => {
  try {
    await Promise.all([fetchCategories(), fetchProducts()]);
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="px-4 pb-10 sm:px-6">
    <p class="sr-only" aria-live="polite">{{ statusAnnouncement }}</p>

    <header class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-foreground">Productos</h1>
        <p class="mt-1 text-sm tabular-nums text-muted-foreground" aria-live="polite">
          {{ summaryLabel }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <router-link
          to="/admin/products/new"
          class="add-product-cta order-first inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-brand-cta px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-cta-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:order-last sm:min-h-10 sm:w-auto"
        >
          <Plus class="h-4 w-4" aria-hidden="true" />
          <span>Añadir producto</span>
        </router-link>

        <button
          type="button"
          :disabled="refreshing"
          aria-label="Actualizar listado de productos"
          class="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-10 sm:flex-none"
          @click="refreshTable"
        >
          <RefreshCw
            :class="['h-4 w-4', refreshing ? 'animate-spin' : '']"
            aria-hidden="true"
          />
          <span>{{ refreshing ? "Actualizando..." : "Actualizar" }}</span>
        </button>

        <router-link
          to="/admin/catalogador"
          class="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-brand-border bg-brand-surface/50 px-3.5 py-2 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-10 sm:flex-none"
        >
          <Sparkles class="h-4 w-4" aria-hidden="true" />
          <span>Catalogar con IA</span>
        </router-link>

        <router-link
          to="/admin/products/import"
          class="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-brand-border bg-card px-3.5 py-2 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-10 sm:flex-none"
        >
          <Upload class="h-4 w-4" aria-hidden="true" />
          <span>Importar catálogo</span>
        </router-link>
      </div>
    </header>

    <ListProductsFilter
      ref="filterRef"
      :categories="categories"
      :initial-filters="activeFilters"
      :loading="searching"
      @search="handleSearch"
    />

    <div
      v-if="categoriesError && !errorMessage"
      role="status"
      class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm text-muted-foreground"
    >
      <span>No se pudieron cargar las categorías; el filtro y las etiquetas pueden estar incompletos.</span>
      <button
        type="button"
        class="inline-flex min-h-9 items-center rounded-md px-2.5 text-xs font-medium text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        @click="fetchCategories"
      >
        Reintentar categorías
      </button>
    </div>

    <div
      v-if="errorMessage"
      role="alert"
      class="mb-5 flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="flex items-start gap-2.5">
        <AlertCircle class="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p class="font-medium">{{ errorMessage }}</p>
      </div>
      <button
        type="button"
        :disabled="refreshing"
        class="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md border border-destructive/50 bg-card px-3.5 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive sm:min-h-9"
        @click="refreshTable"
      >
        Reintentar
      </button>
    </div>

    <section
      v-if="loading"
      role="status"
      aria-label="Cargando productos"
      class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
    >
      <div v-for="n in 5" :key="n" class="flex items-center justify-between gap-4 p-4">
        <div class="flex items-center gap-3">
          <div class="h-10 w-10 animate-pulse rounded-md bg-muted" />
          <div class="space-y-2">
            <div class="h-4 w-44 animate-pulse rounded bg-muted" />
            <div class="h-3 w-64 animate-pulse rounded bg-muted/70" />
          </div>
        </div>
        <div class="hidden h-4 w-20 animate-pulse rounded bg-muted sm:block" />
      </div>
      <span class="sr-only">Cargando productos...</span>
    </section>

    <section
      v-else-if="!errorMessage"
      :aria-busy="searching || refreshing"
      :class="[
        'overflow-hidden rounded-xl border border-border bg-card transition-opacity',
        searching || refreshing ? 'opacity-70' : 'opacity-100',
      ]"
    >
      <div
        v-if="enrichedProducts.length > 0"
        class="flex items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-2.5 md:hidden"
      >
        <label for="mobileProductSort" class="text-xs font-medium text-muted-foreground">
          Ordenar por
        </label>
        <select
          id="mobileProductSort"
          v-model="mobileSortValue"
          class="min-h-11 rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/30"
        >
          <option value="">Predeterminado</option>
          <option value="nombre:asc">Nombre: A a Z</option>
          <option value="nombre:desc">Nombre: Z a A</option>
          <option value="precio_base:asc">Precio base: menor a mayor</option>
          <option value="precio_base:desc">Precio base: mayor a menor</option>
        </select>
      </div>

      <ProductMobileCardList v-if="enrichedProducts.length > 0" :products="enrichedProducts" />

      <div v-else class="px-4 py-10 text-center md:hidden">
        <template v-if="hasActiveFilters">
          <p class="text-sm font-medium text-foreground">
            No se encontraron productos con los filtros actuales.
          </p>
          <p class="mt-1 text-sm text-muted-foreground">
            Prueba quitando alguno o buscando con otro término.
          </p>
          <button
            type="button"
            class="mt-4 inline-flex min-h-11 items-center justify-center rounded-md border border-brand-border bg-brand-surface px-4 py-2 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            @click="resetAllFilters"
          >
            Limpiar filtros
          </button>
        </template>
        <template v-else>
          <p class="text-sm font-medium text-foreground">Aún no hay productos en el catálogo.</p>
          <p class="mt-1 text-sm text-muted-foreground">
            Crea tu primer producto para empezar a gestionar encargos.
          </p>
          <router-link
            to="/admin/products/new"
            class="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-brand-cta px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-cta-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Plus class="h-4 w-4" aria-hidden="true" />
            Añadir producto
          </router-link>
        </template>
      </div>

      <div class="hidden md:block">
        <DataTable
          v-model:sort="sort"
          :rows="enrichedProducts"
          :row-key="(row) => row.id"
          aria-label="Catálogo de productos"
          empty-message="No se encontraron productos"
        >
          <template #empty>
            <div class="py-4">
              <template v-if="hasActiveFilters">
                <p class="text-sm font-medium text-foreground">
                  No se encontraron productos con los filtros actuales.
                </p>
                <p class="mt-1 text-sm text-muted-foreground">
                  Prueba quitando alguno o buscando con otro término.
                </p>
                <button
                  type="button"
                  class="mt-4 inline-flex min-h-9 items-center justify-center rounded-md border border-brand-border bg-brand-surface px-3.5 py-1.5 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  @click="resetAllFilters"
                >
                  Limpiar filtros
                </button>
              </template>
              <template v-else>
                <p class="text-sm font-medium text-foreground">
                  Aún no hay productos en el catálogo.
                </p>
                <p class="mt-1 text-sm text-muted-foreground">
                  Crea tu primer producto para empezar a gestionar encargos.
                </p>
                <router-link
                  to="/admin/products/new"
                  class="mt-4 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md bg-brand-cta px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-brand-cta-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Plus class="h-4 w-4" aria-hidden="true" />
                  Añadir producto
                </router-link>
              </template>
            </div>
          </template>

          <DataTableColumn
            label="Producto"
            prop="nombre"
            cell-class="min-w-72"
            sortable
            sort-key="nombre"
            sort-asc-label="A a Z"
            sort-desc-label="Z a A"
            :cell-component="ProductNameCell"
          />
          <DataTableColumn
            label="Precio base"
            prop="precio_base"
            header-class="text-right"
            cell-class="text-right"
            sortable
            sort-key="precio_base"
            sort-asc-label="menor a mayor"
            sort-desc-label="mayor a menor"
            :cell-component="ProductPriceCell"
          />
          <DataTableColumn label="Estado" prop="activo" :cell-component="ProductStatusCell" />
          <DataTableColumn
            label="Acciones"
            :accessor="(row) => row.id"
            header-class="text-right"
            cell-class="text-right"
            :cell-component="ProductActionsCell"
          />
        </DataTable>
      </div>

      <nav
        v-if="totalPages > 1"
        aria-label="Paginación de productos"
        class="flex flex-col items-center justify-between gap-3 border-t border-border bg-muted/30 px-4 py-3 sm:flex-row"
      >
        <p class="text-sm tabular-nums text-muted-foreground">
          Mostrando {{ rangeStart }}–{{ rangeEnd }} de {{ totalItems }} productos
        </p>

        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="currentPage <= 1 || searching"
            class="inline-flex min-h-11 items-center gap-1 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9"
            @click="goToPage(currentPage - 1)"
          >
            <ChevronLeft class="h-4 w-4" aria-hidden="true" />
            <span>Anterior</span>
          </button>

          <span class="px-2 text-sm font-medium tabular-nums text-foreground">
            Página {{ currentPage }} de {{ totalPages }}
          </span>

          <button
            type="button"
            :disabled="currentPage >= totalPages || searching"
            class="inline-flex min-h-11 items-center gap-1 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9"
            @click="goToPage(currentPage + 1)"
          >
            <span>Siguiente</span>
            <ChevronRight class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </nav>
    </section>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .add-product-cta {
    view-transition-name: add-product-cta;
  }
}
</style>
