<script setup lang="ts">
import { computed, onMounted } from "vue";
import { AlertCircle, RefreshCw, Search, X } from "lucide-vue-next";
import { Button } from "@/components/ui/button";
import InfoTooltip from "@/components/ui/tooltip/InfoTooltip.vue";
import OrdersDataTable from "@/components/dashboard/OrdersDataTable.vue";
import HistoryErrorState from "@/components/dashboard/HistoryErrorState.vue";
import {
  useOrdersHistory,
  type OrdersQuickFilter,
} from "@/composables/orders/useOrdersHistory";
import { ESTADO_LABELS } from "@/utils/orderDisplay";

const {
  loading,
  refreshing,
  loadingMore,
  error,
  refreshError,
  pedidos,
  meta,
  searchQuery,
  activeFilter,
  statusFilter,
  sort,
  hasMore,
  filterCounts,
  hasActiveFilters,
  filteredPedidos,
  gruposPorMes,
  fetchPedidos,
  refreshTable,
  loadMore,
  retryLastFailedAction,
  dismissRefreshError,
  clearFilters,
} = useOrdersHistory();

const QUICK_FILTERS: Array<{ id: OrdersQuickFilter; label: string; description: string }> = [
  {
    id: "todos",
    label: "Todos",
    description:
      "Muestra todos los pedidos cargados: por atender, en proceso, entregados y cancelados.",
  },
  {
    id: "por_atender",
    label: "Por atender",
    description:
      "Solicitudes que requieren acción antes de producir: Cotizando (responder precio), Pendiente de confirmación (aprobar fecha) y Esperando anticipo.",
  },
  {
    id: "en_proceso",
    label: "En proceso",
    description:
      "Pedidos ya confirmados con fecha acordada por mes: Confirmado, En proceso y Terminado.",
  },
  {
    id: "retrasados",
    label: "Retrasados",
    description:
      "Pedidos cuya fecha de entrega acordada ya pasó y todavía no están marcados como entregados.",
  },
];

const STATUS_OPTIONS = Object.entries(ESTADO_LABELS).map(([value, label]) => ({
  value,
  label,
}));

const SORT_OPTIONS = [
  { value: "", label: "Orden predeterminado" },
  { value: "fecha_entrega_acordada:asc", label: "Entrega: más próxima" },
  { value: "fecha_entrega_acordada:desc", label: "Entrega: más lejana" },
  { value: "precio_final_total:desc", label: "Precio: mayor a menor" },
  { value: "precio_final_total:asc", label: "Precio: menor a mayor" },
  { value: "cliente_nombre:asc", label: "Cliente: A–Z" },
];

const selectedSortValue = computed({
  get: () => (sort.value ? `${sort.value.key}:${sort.value.direction}` : ""),
  set: (value: string) => {
    if (!value) {
      sort.value = null;
      return;
    }
    const [key, direction] = value.split(":");
    if (key && (direction === "asc" || direction === "desc")) {
      sort.value = { key, direction };
    }
  },
});

const activeFilterDescription = computed(
  () => QUICK_FILTERS.find((item) => item.id === activeFilter.value)?.description ?? "",
);

const summaryText = computed(() => {
  const total = meta.value.total || pedidos.value.length;
  if (hasMore.value) {
    return `Mostrando ${filteredPedidos.value.length} de ${pedidos.value.length} cargados (${total} totales)`;
  }
  return `Mostrando ${filteredPedidos.value.length} de ${total} ${total === 1 ? "pedido" : "pedidos"}`;
});

onMounted(fetchPedidos);
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 py-6 sm:px-6">
    <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-foreground">Historial de Pedidos</h1>
        <p
          v-if="!loading && !error && pedidos.length > 0"
          class="mt-0.5 text-sm text-muted-foreground tabular-nums"
        >
          {{ summaryText }}
        </p>
      </div>
      <Button
        v-if="!error"
        type="button"
        variant="outline"
        :disabled="refreshing || loading"
        class="min-h-9 border-brand-border bg-card text-brand-ink hover:bg-brand-surface"
        @click="refreshTable"
      >
        <RefreshCw
          class="h-4 w-4 motion-reduce:animate-none"
          :class="{ 'animate-spin': refreshing }"
          aria-hidden="true"
        />
        {{ refreshing ? "Actualizando..." : "Actualizar" }}
      </Button>
    </div>

    <!-- Región viva para anunciar cambios de conteo al filtrar o cargar más -->
    <p v-if="!loading && !error && pedidos.length > 0" class="sr-only" aria-live="polite">
      {{ summaryText }}
    </p>

    <!-- Aviso no destructivo cuando falla una recarga o paginación teniendo datos cargados -->
    <div
      v-if="refreshError && pedidos.length > 0"
      role="alert"
      class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive dark:text-destructive-foreground"
    >
      <div class="flex items-center gap-2">
        <AlertCircle class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{{ refreshError }}</span>
      </div>
      <div class="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          :disabled="refreshing || loadingMore"
          class="min-h-9 border-destructive/40 bg-card text-destructive hover:bg-destructive/10 dark:text-destructive-foreground"
          @click="retryLastFailedAction"
        >
          Reintentar
        </Button>
        <button
          type="button"
          aria-label="Cerrar aviso"
          class="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-current opacity-80 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          @click="dismissRefreshError"
        >
          <X class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>

    <!-- Barra operativa: buscador + filtros rápidos (≤4 chips) + estado/orden -->
    <div
      v-if="!loading && !error && pedidos.length > 0"
      class="mb-6 space-y-3 rounded-lg border border-border bg-card p-4 shadow-xs"
    >
      <div class="flex flex-wrap items-center gap-3">
        <div class="relative min-w-[240px] flex-1">
          <label for="orders-search" class="sr-only">Buscar pedidos</label>
          <Search
            class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            id="orders-search"
            v-model="searchQuery"
            type="search"
            placeholder="Buscar por cliente, #ID, referencia, categoría o estado..."
            class="h-9 w-full rounded-md border border-input bg-background pl-9 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <button
            v-if="searchQuery"
            type="button"
            aria-label="Limpiar búsqueda"
            class="absolute right-0.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            @click="searchQuery = ''"
          >
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <label for="orders-status-filter" class="sr-only">Filtrar por estado exacto</label>
          <select
            id="orders-status-filter"
            v-model="statusFilter"
            class="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Todos los estados</option>
            <option v-for="option in STATUS_OPTIONS" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>

          <label for="orders-sort-select" class="sr-only">Ordenar pedidos</label>
          <select
            id="orders-sort-select"
            v-model="selectedSortValue"
            class="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option v-for="option in SORT_OPTIONS" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>

          <Button
            v-if="hasActiveFilters"
            type="button"
            variant="ghost"
            size="sm"
            class="min-h-9 text-muted-foreground hover:text-foreground"
            @click="clearFilters"
          >
            Limpiar filtros
          </Button>
        </div>
      </div>

      <div
        role="group"
        aria-label="Filtrar pedidos por prioridad operativa"
        class="flex flex-wrap items-center gap-2"
      >
        <InfoTooltip
          v-for="chip in QUICK_FILTERS"
          :key="chip.id"
          :heading="chip.label"
          :text="chip.description"
          :tap-to-open="false"
        >
          <button
            type="button"
            :aria-pressed="activeFilter === chip.id"
            :class="[
              'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              activeFilter === chip.id
                ? 'border-brand-cta bg-brand-cta text-brand-cta-foreground'
                : 'border-border bg-background text-foreground hover:bg-brand-surface hover:text-brand-ink',
            ]"
            @click="activeFilter = chip.id"
          >
            <span>{{ chip.label }}</span>
            <span
              :class="[
                'rounded-full px-1.5 py-0.5 text-xs tabular-nums',
                activeFilter === chip.id
                  ? 'bg-brand-cta-foreground/20 text-brand-cta-foreground'
                  : 'bg-muted text-muted-foreground',
              ]"
            >
              {{ filterCounts[chip.id] }}
            </span>
          </button>
        </InfoTooltip>
      </div>

      <p v-if="activeFilterDescription" class="text-xs text-muted-foreground">
        {{ activeFilterDescription }}
      </p>
    </div>

    <!-- Skeleton accesible durante la carga inicial -->
    <div v-if="loading" role="status" aria-live="polite" class="space-y-4">
      <span class="sr-only">Cargando historial de pedidos...</span>
      <div class="animate-pulse motion-reduce:animate-none rounded-lg border border-border bg-card p-4">
        <div class="h-9 w-full max-w-md rounded-md bg-muted" />
        <div class="mt-3 flex flex-wrap gap-2">
          <div class="h-9 w-20 rounded-full bg-muted" />
          <div class="h-9 w-28 rounded-full bg-muted" />
          <div class="h-9 w-28 rounded-full bg-muted" />
          <div class="h-9 w-28 rounded-full bg-muted" />
        </div>
      </div>
      <div class="space-y-3 rounded-lg border border-border bg-card p-4">
        <div v-for="n in 4" :key="n" class="flex items-center justify-between gap-4 py-2">
          <div class="flex flex-1 items-center gap-3">
            <div class="h-14 w-14 shrink-0 animate-pulse motion-reduce:animate-none rounded-md bg-muted" />
            <div class="max-w-xs flex-1 space-y-2">
              <div class="h-4 w-3/4 animate-pulse motion-reduce:animate-none rounded bg-muted" />
              <div class="h-3 w-1/2 animate-pulse motion-reduce:animate-none rounded bg-muted" />
            </div>
          </div>
          <div class="hidden h-6 w-24 animate-pulse motion-reduce:animate-none rounded bg-muted sm:block" />
          <div class="h-7 w-20 animate-pulse motion-reduce:animate-none rounded-full bg-muted" />
        </div>
      </div>
    </div>

    <HistoryErrorState
      v-else-if="error"
      :message="error"
      :retrying="refreshing"
      @retry="refreshTable"
    />

    <div
      v-else-if="pedidos.length === 0"
      class="rounded-lg border border-border bg-card p-8 text-center shadow-xs"
    >
      <p class="text-base font-medium text-foreground">No hay pedidos registrados todavía</p>
      <p class="mt-1 text-sm text-muted-foreground">
        Cuando lleguen encargos o confirmes solicitudes aparecerán organizados por mes aquí.
      </p>
      <router-link
        to="/admin/solicitudes"
        class="mt-4 inline-flex min-h-9 items-center justify-center rounded-md bg-brand-cta px-4 py-2 text-sm font-medium text-brand-cta-foreground transition-colors hover:bg-brand-cta-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        Ir a solicitudes
      </router-link>
    </div>

    <div v-else class="space-y-8">
      <div
        v-if="filteredPedidos.length === 0"
        class="rounded-lg border border-border bg-card p-8 text-center shadow-xs"
      >
        <p class="text-base font-medium text-foreground">
          No encontramos pedidos con esos filtros
        </p>
        <p class="mt-1 text-sm text-muted-foreground">
          <template v-if="hasMore">
            Se revisaron los {{ pedidos.length }} pedidos cargados de {{ meta.total }} totales.
            Puedes cargar más pedidos o limpiar los filtros activos.
          </template>
          <template v-else>
            Prueba otra búsqueda o limpia los filtros activos para ver todo el historial.
          </template>
        </p>
        <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button
            v-if="activeFilter !== 'todos'"
            type="button"
            variant="outline"
            class="min-h-9 border-brand-border text-brand-ink hover:bg-brand-surface"
            @click="
              activeFilter = 'todos';
              statusFilter = '';
              searchQuery = '';
            "
          >
            Ver todos los pedidos
          </Button>
          <Button
            v-else
            type="button"
            variant="outline"
            class="min-h-9 border-brand-border text-brand-ink hover:bg-brand-surface"
            @click="clearFilters"
          >
            Limpiar filtros
          </Button>
          <Button
            v-if="hasMore"
            type="button"
            :disabled="loadingMore"
            class="min-h-9 bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta-hover"
            @click="loadMore"
          >
            <RefreshCw
              v-if="loadingMore"
              class="h-4 w-4 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            {{ loadingMore ? "Cargando más..." : "Cargar más pedidos" }}
          </Button>
        </div>
      </div>

      <template v-else>
        <section v-for="grupo in gruposPorMes" :key="grupo.key">
          <div
            class="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2"
          >
            <h2 class="text-base font-semibold text-foreground">{{ grupo.label }}</h2>
            <span class="text-xs font-medium text-muted-foreground tabular-nums">
              {{ grupo.pedidos.length }} {{ grupo.pedidos.length === 1 ? "pedido" : "pedidos" }}
            </span>
          </div>

          <div class="overflow-hidden rounded-lg border border-border bg-card shadow-xs">
            <OrdersDataTable
              v-model:sort="sort"
              :rows="grupo.pedidos"
              :aria-label="`Pedidos de ${grupo.label}`"
              sortable
            />
          </div>
        </section>

        <div v-if="hasMore" class="flex flex-col items-center gap-2 pt-2 text-center">
          <p class="text-xs text-muted-foreground tabular-nums">
            Cargados {{ pedidos.length }} de {{ meta.total }} pedidos
          </p>
          <Button
            type="button"
            variant="outline"
            :disabled="loadingMore"
            class="min-h-9 border-brand-border bg-card text-brand-ink hover:bg-brand-surface"
            @click="loadMore"
          >
            <RefreshCw
              v-if="loadingMore"
              class="h-4 w-4 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            {{ loadingMore ? "Cargando más..." : "Cargar más pedidos" }}
          </Button>
        </div>
      </template>
    </div>
  </div>
</template>
