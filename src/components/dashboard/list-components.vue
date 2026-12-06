<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter, type LocationQuery, type LocationQueryRaw } from "vue-router";
import { storeToRefs } from "pinia";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Filter,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-vue-next";
import ComponentMobileCardList from "@/components/dashboard/ComponentMobileCardList.vue";
import ComponentActionsCell from "@/components/dashboard/component-table-cells/ComponentActionsCell.vue";
import ComponentNameCell from "@/components/dashboard/component-table-cells/ComponentNameCell.vue";
import ComponentStatusCell from "@/components/dashboard/component-table-cells/ComponentStatusCell.vue";
import ComponentTipoCell from "@/components/dashboard/component-table-cells/ComponentTipoCell.vue";
import ComponentUnidadCell from "@/components/dashboard/component-table-cells/ComponentUnidadCell.vue";
import {
  formatComponentTipo,
  isComponentActive,
  type ComponentTableRow,
} from "@/components/dashboard/component-table-cells/componentCellFormatters";
import { DataTable, DataTableColumn, type DataTableSort } from "@/components/ui";
import { useComponentsStore } from "@/stores/componentsStore";

const PAGE_SIZE = 20;
const ALLOWED_SORT_KEYS = new Set(["nombre", "tipo", "unidad_medida"]);
const DEFAULT_TIPOS = ["MATERIAL", "ELEMENTO_ELABORADO"];

const route = useRoute();
const router = useRouter();
const componentsStore = useComponentsStore();
const { components, isLoading, isFetched, error } = storeToRefs(componentsStore);

const readSingleQueryValue = (value: LocationQuery[string]): string | undefined => {
  if (Array.isArray(value)) {
    const first = value.find((item) => typeof item === "string" && item.trim().length > 0);
    return first?.trim();
  }
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
};

const parseInitialQuery = (query: LocationQuery) => {
  const search = readSingleQueryValue(query.search) ?? "";
  const tipo = readSingleQueryValue(query.tipo) ?? "";
  const rawActivo = readSingleQueryValue(query.activo);
  const activo = rawActivo === "true" || rawActivo === "false" ? rawActivo : "";
  const rawPedidoPrevio = readSingleQueryValue(query.pedido_previo);
  const pedidoPrevio =
    rawPedidoPrevio === "true" || rawPedidoPrevio === "false" ? rawPedidoPrevio : "";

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

  return { search, tipo, activo, pedidoPrevio, initialSort, initialPage };
};

const initialState = parseInitialQuery(route.query);

const searchQuery = ref(initialState.search);
const tipoFilter = ref(initialState.tipo);
const activoFilter = ref(initialState.activo);
const pedidoPrevioFilter = ref(initialState.pedidoPrevio);
const sort = ref<DataTableSort | null>(initialState.initialSort);
const currentPage = ref(initialState.initialPage);
const showFilters = ref(false);
const refreshing = ref(false);
const statusAnnouncement = ref("");

const trimmedSearch = computed(() => searchQuery.value.trim());

const availableTipos = computed(() => {
  const set = new Set<string>(DEFAULT_TIPOS);
  for (const comp of components.value) {
    if (comp.tipo && comp.tipo.trim()) {
      set.add(comp.tipo.trim());
    }
  }
  if (tipoFilter.value && !set.has(tipoFilter.value)) {
    set.add(tipoFilter.value);
  }
  return Array.from(set).map((value) => ({
    value,
    label: formatComponentTipo(value),
  }));
});

const activeSelectFilterCount = computed(() => {
  let count = 0;
  if (tipoFilter.value !== "") count += 1;
  if (activoFilter.value !== "") count += 1;
  if (pedidoPrevioFilter.value !== "") count += 1;
  return count;
});

const hasActiveFilters = computed(
  () => trimmedSearch.value.length > 0 || activeSelectFilterCount.value > 0,
);

const activeChips = computed(() => {
  const chips: Array<{ key: "search" | "tipo" | "activo" | "pedido_previo"; label: string }> = [];
  if (trimmedSearch.value) {
    chips.push({ key: "search", label: `Búsqueda: "${trimmedSearch.value}"` });
  }
  if (tipoFilter.value) {
    chips.push({ key: "tipo", label: `Tipo: ${formatComponentTipo(tipoFilter.value)}` });
  }
  if (activoFilter.value !== "") {
    chips.push({
      key: "activo",
      label: `Estado: ${activoFilter.value === "true" ? "Activo" : "Inactivo"}`,
    });
  }
  if (pedidoPrevioFilter.value !== "") {
    chips.push({
      key: "pedido_previo",
      label:
        pedidoPrevioFilter.value === "true"
          ? "Pedido previo: Sí"
          : "Pedido previo: No",
    });
  }
  return chips;
});

const filteredComponents = computed(() => {
  const query = trimmedSearch.value.toLowerCase();
  return components.value.filter((comp) => {
    if (tipoFilter.value && comp.tipo.toUpperCase() !== tipoFilter.value.toUpperCase()) {
      return false;
    }
    if (activoFilter.value !== "") {
      const expectedActive = activoFilter.value === "true";
      if (isComponentActive(comp) !== expectedActive) {
        return false;
      }
    }
    if (pedidoPrevioFilter.value !== "") {
      const expectedLead = pedidoPrevioFilter.value === "true";
      if (Boolean(comp.requiere_pedido_previo) !== expectedLead) {
        return false;
      }
    }
    if (!query) return true;
    return (
      comp.nombre.toLowerCase().includes(query) ||
      (comp.descripcion && comp.descripcion.toLowerCase().includes(query)) ||
      comp.tipo.toLowerCase().includes(query) ||
      formatComponentTipo(comp.tipo).toLowerCase().includes(query) ||
      comp.unidad_medida.toLowerCase().includes(query)
    );
  });
});

const sortedComponents = computed(() => {
  const list = [...filteredComponents.value];
  const currentSort = sort.value;
  if (!currentSort) return list;

  const multiplier = currentSort.direction === "asc" ? 1 : -1;
  list.sort((a, b) => {
    let valA = "";
    let valB = "";
    if (currentSort.key === "nombre") {
      valA = a.nombre;
      valB = b.nombre;
    } else if (currentSort.key === "tipo") {
      valA = formatComponentTipo(a.tipo);
      valB = formatComponentTipo(b.tipo);
    } else if (currentSort.key === "unidad_medida") {
      valA = a.unidad_medida;
      valB = b.unidad_medida;
    }
    return valA.localeCompare(valB, "es", { sensitivity: "base" }) * multiplier;
  });
  return list;
});

const totalItems = computed(() => sortedComponents.value.length);
const totalPages = computed(() => Math.max(1, Math.ceil(totalItems.value / PAGE_SIZE)));

watch(totalPages, (nextTotalPages) => {
  if (currentPage.value > nextTotalPages) {
    currentPage.value = nextTotalPages;
  }
});

const paginatedRows = computed<ComponentTableRow[]>(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE;
  return sortedComponents.value.slice(start, start + PAGE_SIZE) as ComponentTableRow[];
});

const rangeStart = computed(() =>
  totalItems.value === 0 ? 0 : (currentPage.value - 1) * PAGE_SIZE + 1,
);
const rangeEnd = computed(() => Math.min(currentPage.value * PAGE_SIZE, totalItems.value));

const showInitialSkeleton = computed(
  () => isLoading.value && !isFetched.value && !error.value,
);

const summaryLabel = computed(() => {
  if (showInitialSkeleton.value) return "Cargando catálogo...";
  if (error.value) return "Error al cargar el catálogo";
  if (totalItems.value === 0) {
    return hasActiveFilters.value ? "0 resultados" : "Sin componentes registrados";
  }
  return totalItems.value === 1 ? "1 componente" : `${totalItems.value} componentes`;
});

const buildRouteQuery = (): LocationQueryRaw => {
  const next: LocationQueryRaw = {};
  if (trimmedSearch.value) next.search = trimmedSearch.value;
  if (tipoFilter.value) next.tipo = tipoFilter.value;
  if (activoFilter.value) next.activo = activoFilter.value;
  if (pedidoPrevioFilter.value) next.pedido_previo = pedidoPrevioFilter.value;
  if (sort.value) next.sort = `${sort.value.key}:${sort.value.direction}`;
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

watch([trimmedSearch, tipoFilter, activoFilter, pedidoPrevioFilter], () => {
  currentPage.value = 1;
  syncRouteQuery();
});

const describeSort = (value: DataTableSort | null): string => {
  if (!value) return "Orden restablecido al predeterminado.";
  const dirLabel = value.direction === "asc" ? "A a Z" : "Z a A";
  if (value.key === "nombre") return `Componentes ordenados por nombre de ${dirLabel}.`;
  if (value.key === "tipo") return `Componentes ordenados por tipo de ${dirLabel}.`;
  return `Componentes ordenados por unidad de ${dirLabel}.`;
};

watch(sort, (nextSort) => {
  currentPage.value = 1;
  syncRouteQuery();
  statusAnnouncement.value = describeSort(nextSort);
});

watch(currentPage, () => {
  syncRouteQuery();
});

const mobileSortValue = computed({
  get: () => (sort.value ? `${sort.value.key}:${sort.value.direction}` : ""),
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

const clearSearch = () => {
  searchQuery.value = "";
};

const clearSelectFilters = () => {
  tipoFilter.value = "";
  activoFilter.value = "";
  pedidoPrevioFilter.value = "";
};

const clearAllFilters = () => {
  searchQuery.value = "";
  clearSelectFilters();
};

const removeChip = (key: "search" | "tipo" | "activo" | "pedido_previo") => {
  if (key === "search") searchQuery.value = "";
  if (key === "tipo") tipoFilter.value = "";
  if (key === "activo") activoFilter.value = "";
  if (key === "pedido_previo") pedidoPrevioFilter.value = "";
};

const goToPage = (page: number) => {
  const clamped = Math.min(Math.max(1, page), totalPages.value);
  if (clamped !== currentPage.value) {
    currentPage.value = clamped;
  }
};

const refreshComponents = async () => {
  refreshing.value = true;
  try {
    await componentsStore.fetchComponents(true);
    if (!error.value) {
      statusAnnouncement.value = `Catálogo actualizado: ${summaryLabel.value}.`;
    }
  } finally {
    refreshing.value = false;
  }
};

const selectClass =
  "min-h-11 sm:min-h-10 rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/30";

onMounted(() => {
  void componentsStore.fetchComponents();
});
</script>

<template>
  <div class="px-4 pb-10 sm:px-6">
    <p class="sr-only" aria-live="polite">{{ statusAnnouncement }}</p>

    <header class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-foreground">Componentes</h1>
        <p class="mt-1 text-sm tabular-nums text-muted-foreground" aria-live="polite">
          {{ summaryLabel }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <router-link
          to="/admin/components/new"
          class="order-first inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-brand-cta px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-cta-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:order-last sm:min-h-10 sm:w-auto"
        >
          <Plus class="h-4 w-4" aria-hidden="true" />
          <span>Crear componente</span>
        </router-link>

        <button
          type="button"
          :disabled="refreshing"
          aria-label="Actualizar listado de componentes"
          class="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-10 sm:flex-none"
          @click="refreshComponents"
        >
          <RefreshCw
            :class="['h-4 w-4', refreshing ? 'animate-spin' : '']"
            aria-hidden="true"
          />
          <span>{{ refreshing ? "Actualizando..." : "Actualizar" }}</span>
        </button>
      </div>
    </header>

    <section class="mb-5" aria-label="Filtros de componentes">
      <div class="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div class="relative flex-1">
          <label for="componentSearch" class="sr-only">Buscar componentes</label>
          <div class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
            <Search
              class="h-4 w-4 text-text-page2 dark:text-muted-foreground"
              aria-hidden="true"
            />
          </div>
          <input
            id="componentSearch"
            v-model="searchQuery"
            type="search"
            placeholder="Buscar por nombre, descripción, tipo o unidad..."
            class="block min-h-11 w-full rounded-md border border-border bg-card py-2 pl-10 pr-11 text-sm text-foreground placeholder:text-text-page2 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/30 sm:min-h-10 dark:placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
          />
          <button
            v-if="searchQuery.length > 0"
            type="button"
            aria-label="Limpiar búsqueda"
            class="absolute inset-y-0 right-0 inline-flex min-w-11 items-center justify-center rounded-r-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-w-9"
            @click="clearSearch"
          >
            <X class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          :aria-expanded="showFilters"
          aria-controls="components-filter-panel"
          class="relative inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-10 md:hidden"
          @click="showFilters = !showFilters"
        >
          <Filter class="h-4 w-4" aria-hidden="true" />
          <span>Filtros</span>
          <span
            v-if="activeSelectFilterCount > 0"
            class="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-cta px-1.5 text-xs font-semibold text-white"
          >
            {{ activeSelectFilterCount }}
          </span>
        </button>
      </div>

      <div
        id="components-filter-panel"
        :class="[
          'mt-3 rounded-xl border border-border bg-card p-4 md:p-3.5',
          showFilters ? 'block' : 'hidden md:block',
        ]"
      >
        <div
          class="grid grid-cols-1 gap-3 sm:grid-cols-2 md:flex md:flex-wrap md:items-end md:gap-4"
        >
          <div class="flex flex-col gap-1.5 md:min-w-48">
            <label
              for="componentTipoFilter"
              class="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Tipo
            </label>
            <select id="componentTipoFilter" v-model="tipoFilter" :class="selectClass">
              <option value="">Todos los tipos</option>
              <option v-for="option in availableTipos" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>

          <div class="flex flex-col gap-1.5 md:min-w-44">
            <label
              for="componentActivoFilter"
              class="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Estado
            </label>
            <select id="componentActivoFilter" v-model="activoFilter" :class="selectClass">
              <option value="">Todos los estados</option>
              <option value="true">Activo</option>
              <option value="false">Inactivo</option>
            </select>
          </div>

          <div class="flex flex-col gap-1.5 md:min-w-48">
            <label
              for="componentLeadTimeFilter"
              class="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Pedido previo
            </label>
            <select
              id="componentLeadTimeFilter"
              v-model="pedidoPrevioFilter"
              :class="selectClass"
            >
              <option value="">Todos</option>
              <option value="true">Requiere pedido previo</option>
              <option value="false">Sin pedido previo</option>
            </select>
          </div>

          <div
            v-if="activeSelectFilterCount > 0"
            class="flex justify-end sm:col-span-2 md:ml-auto"
          >
            <button
              type="button"
              class="inline-flex min-h-11 items-center gap-1 rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"
              @click="clearSelectFilters"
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
          @click="clearAllFilters"
        >
          Limpiar todo
        </button>
      </div>
    </section>

    <div
      v-if="error"
      role="alert"
      class="mb-5 flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="flex items-start gap-2.5">
        <AlertCircle class="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p class="font-medium">{{ error }}</p>
      </div>
      <button
        type="button"
        :disabled="refreshing"
        class="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md border border-destructive/50 bg-card px-3.5 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive sm:min-h-9"
        @click="refreshComponents"
      >
        Reintentar
      </button>
    </div>

    <section
      v-if="showInitialSkeleton"
      role="status"
      aria-label="Cargando componentes"
      class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
    >
      <div v-for="n in 5" :key="n" class="flex items-center justify-between gap-4 p-4">
        <div class="space-y-2">
          <div class="h-4 w-48 animate-pulse rounded bg-muted" />
          <div class="h-3 w-64 animate-pulse rounded bg-muted/70" />
        </div>
        <div class="hidden h-4 w-24 animate-pulse rounded bg-muted sm:block" />
      </div>
      <span class="sr-only">Cargando componentes...</span>
    </section>

    <section
      v-else-if="!error"
      :aria-busy="refreshing"
      :class="[
        'overflow-hidden rounded-xl border border-border bg-card transition-opacity',
        refreshing ? 'opacity-70' : 'opacity-100',
      ]"
    >
      <div
        v-if="paginatedRows.length > 0"
        class="flex items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-2.5 md:hidden"
      >
        <label for="mobileComponentSort" class="text-xs font-medium text-muted-foreground">
          Ordenar por
        </label>
        <select
          id="mobileComponentSort"
          v-model="mobileSortValue"
          class="min-h-11 rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/30"
        >
          <option value="">Predeterminado</option>
          <option value="nombre:asc">Nombre: A a Z</option>
          <option value="nombre:desc">Nombre: Z a A</option>
          <option value="tipo:asc">Tipo: A a Z</option>
          <option value="tipo:desc">Tipo: Z a A</option>
          <option value="unidad_medida:asc">Unidad: A a Z</option>
          <option value="unidad_medida:desc">Unidad: Z a A</option>
        </select>
      </div>

      <ComponentMobileCardList v-if="paginatedRows.length > 0" :components="paginatedRows" />

      <div v-else class="px-4 py-10 text-center md:hidden">
        <template v-if="hasActiveFilters">
          <p class="text-sm font-medium text-foreground">
            No se encontraron componentes con los filtros actuales.
          </p>
          <p class="mt-1 text-sm text-muted-foreground">
            Prueba quitando alguno o buscando con otro término.
          </p>
          <button
            type="button"
            class="mt-4 inline-flex min-h-11 items-center justify-center rounded-md border border-brand-border bg-brand-surface px-4 py-2 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            @click="clearAllFilters"
          >
            Limpiar filtros
          </button>
        </template>
        <template v-else>
          <p class="text-sm font-medium text-foreground">
            Aún no hay componentes registrados.
          </p>
          <p class="mt-1 text-sm text-muted-foreground">
            Crea tu primer material o elemento elaborado para usarlo en las recetas de productos.
          </p>
          <router-link
            to="/admin/components/new"
            class="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-brand-cta px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-cta-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Plus class="h-4 w-4" aria-hidden="true" />
            Crear componente
          </router-link>
        </template>
      </div>

      <div class="hidden md:block">
        <DataTable
          v-model:sort="sort"
          :rows="paginatedRows"
          :row-key="(row) => row.id"
          aria-label="Catálogo de componentes"
          empty-message="No se encontraron componentes"
        >
          <template #empty>
            <div class="py-4">
              <template v-if="hasActiveFilters">
                <p class="text-sm font-medium text-foreground">
                  No se encontraron componentes con los filtros actuales.
                </p>
                <p class="mt-1 text-sm text-muted-foreground">
                  Prueba quitando alguno o buscando con otro término.
                </p>
                <button
                  type="button"
                  class="mt-4 inline-flex min-h-9 items-center justify-center rounded-md border border-brand-border bg-brand-surface px-3.5 py-1.5 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  @click="clearAllFilters"
                >
                  Limpiar filtros
                </button>
              </template>
              <template v-else>
                <p class="text-sm font-medium text-foreground">
                  Aún no hay componentes registrados.
                </p>
                <p class="mt-1 text-sm text-muted-foreground">
                  Crea tu primer material o elemento elaborado para usarlo en las recetas de productos.
                </p>
                <router-link
                  to="/admin/components/new"
                  class="mt-4 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md bg-brand-cta px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-brand-cta-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Plus class="h-4 w-4" aria-hidden="true" />
                  Crear componente
                </router-link>
              </template>
            </div>
          </template>

          <DataTableColumn
            label="Componente"
            prop="nombre"
            cell-class="min-w-64"
            sortable
            sort-key="nombre"
            sort-asc-label="A a Z"
            sort-desc-label="Z a A"
            :cell-component="ComponentNameCell"
          />
          <DataTableColumn
            label="Tipo"
            prop="tipo"
            sortable
            sort-key="tipo"
            sort-asc-label="A a Z"
            sort-desc-label="Z a A"
            :cell-component="ComponentTipoCell"
          />
          <DataTableColumn
            label="Unidad"
            prop="unidad_medida"
            sortable
            sort-key="unidad_medida"
            sort-asc-label="A a Z"
            sort-desc-label="Z a A"
            :cell-component="ComponentUnidadCell"
          />
          <DataTableColumn
            label="Estado"
            prop="activo"
            :cell-component="ComponentStatusCell"
          />
          <DataTableColumn
            label="Acciones"
            :accessor="(row) => row.id"
            header-class="text-right"
            cell-class="text-right"
            :cell-component="ComponentActionsCell"
          />
        </DataTable>
      </div>

      <nav
        v-if="totalPages > 1"
        aria-label="Paginación de componentes"
        class="flex flex-col items-center justify-between gap-3 border-t border-border bg-muted/30 px-4 py-3 sm:flex-row"
      >
        <p class="text-sm tabular-nums text-muted-foreground">
          Mostrando {{ rangeStart }}–{{ rangeEnd }} de {{ totalItems }} componentes
        </p>

        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="currentPage <= 1 || refreshing"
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
            :disabled="currentPage >= totalPages || refreshing"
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

<style scoped></style>
