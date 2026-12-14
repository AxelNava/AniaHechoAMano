<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import {
  AlertCircle,
  ChevronRight,
  Package,
  Pencil,
  RefreshCw,
  Search,
  X,
} from "lucide-vue-next";
import { Button } from "@/components/ui/button";
import InfoTooltip from "@/components/ui/tooltip/InfoTooltip.vue";
import OrdersDataTable from "@/components/dashboard/OrdersDataTable.vue";
import HistoryErrorState from "@/components/dashboard/HistoryErrorState.vue";
import { type OrdersQuickFilter } from "@/composables/orders/useOrdersHistory";
import { useProductOrderHistory } from "@/composables/orders/useProductOrderHistory";
import {
  getProductImageBinaryUrl,
  resolveProductBinaryUrl,
  resolveProductImageUrl,
} from "@/services/products/productApi";
import { ESTADO_LABELS, formatCurrency } from "@/utils/orderDisplay";

const route = useRoute();
const routeProductId = computed(() => route.params.id);

const {
  productId,
  loading,
  refreshing,
  loadingMore,
  error,
  errorKind,
  refreshError,
  lastUpdatedLabel,
  refreshAnnouncement,
  product,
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
  refreshTable,
  loadMore,
  retryLastFailedAction,
  dismissRefreshError,
  clearFilters,
} = useProductOrderHistory(routeProductId);

const imageFailed = ref(false);

const productCoverUrl = computed(() => {
  const current = product.value;
  if (!current?.imagenes?.length) return "";

  const portada =
    current.imagenes.find((img) => img.es_portada) ??
    [...current.imagenes].sort((a, b) => a.orden - b.orden)[0];
  if (!portada) return "";

  if (portada.binario_url) {
    return resolveProductBinaryUrl(portada.binario_url);
  }
  if (portada.id !== undefined) {
    return getProductImageBinaryUrl(current.id, portada.id);
  }
  return resolveProductImageUrl(portada.url);
});

watch(productCoverUrl, () => {
  imageFailed.value = false;
});

const productCategory = computed(() => pedidos.value.find((p) => p.categoria)?.categoria ?? "");

const QUICK_FILTERS: Array<{ id: OrdersQuickFilter; label: string; description: string }> = [
  {
    id: "todos",
    label: "Todos",
    description:
      "Muestra todos los pedidos cargados de este producto: por atender, en proceso, entregados y cancelados.",
  },
  {
    id: "por_atender",
    label: "Por atender",
    description:
      "Solicitudes que requieren acción antes de producir: Cotizando, Pendiente de confirmación y Esperando anticipo.",
  },
  {
    id: "en_proceso",
    label: "En proceso",
    description: "Pedidos confirmados en elaboración o terminados listos para entrega.",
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

const tableAriaLabel = computed(() =>
  product.value?.nombre
    ? `Pedidos del producto ${product.value.nombre}`
    : `Pedidos del producto #${Number.isFinite(productId.value) ? productId.value : ""}`,
);

const isTerminalMissingError = computed(
  () => errorKind.value === "not_found" || errorKind.value === "invalid",
);
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 py-6 sm:px-6">
    <!-- Ruta de navegación -->
    <nav aria-label="Ruta de navegación" class="mb-4">
      <ol class="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
        <li>
          <router-link
            to="/admin/products"
            class="rounded-sm transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Productos
          </router-link>
        </li>
        <li aria-hidden="true">
          <ChevronRight class="h-3.5 w-3.5 shrink-0" />
        </li>
        <li v-if="product">
          <router-link
            :to="{ name: 'admin-product-edit', params: { id: product.id } }"
            class="rounded-sm transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {{ product.nombre }}
          </router-link>
        </li>
        <li v-else class="text-muted-foreground">
          {{ Number.isInteger(productId) && productId > 0 ? `Producto #${productId}` : "Producto" }}
        </li>
        <li aria-hidden="true">
          <ChevronRight class="h-3.5 w-3.5 shrink-0" />
        </li>
        <li aria-current="page" class="font-medium text-foreground">Pedidos</li>
      </ol>
    </nav>

    <!-- Skeleton accesible durante la carga inicial -->
    <div v-if="loading" role="status" aria-live="polite" class="space-y-4">
      <span class="sr-only">Cargando historial de pedidos del producto...</span>
      <div
        class="flex flex-wrap items-center justify-between gap-4 animate-pulse motion-reduce:animate-none"
      >
        <div class="flex items-center gap-3.5">
          <div class="h-14 w-14 shrink-0 rounded-lg bg-muted" />
          <div class="space-y-2">
            <div class="h-6 w-56 rounded bg-muted" />
            <div class="h-4 w-40 rounded bg-muted" />
          </div>
        </div>
        <div class="h-9 w-28 rounded-md bg-muted" />
      </div>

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
            <div class="h-12 w-12 shrink-0 animate-pulse motion-reduce:animate-none rounded-md bg-muted" />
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

    <!-- Error terminal: ID inválido o producto no encontrado (sin bucle de reintento) -->
    <div
      v-else-if="isTerminalMissingError"
      role="alert"
      class="rounded-lg border border-border bg-card px-6 py-12 text-center shadow-xs"
    >
      <div
        class="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10"
      >
        <AlertCircle class="h-7 w-7 text-destructive" aria-hidden="true" />
      </div>
      <h1 class="text-lg font-semibold text-foreground">
        {{ errorKind === "invalid" ? "Identificador de producto no válido" : "Producto no encontrado" }}
      </h1>
      <p class="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        {{ error }}
      </p>
      <div class="mt-5 flex flex-wrap items-center justify-center gap-2">
        <router-link
          to="/admin/products"
          class="inline-flex min-h-9 items-center justify-center rounded-md bg-brand-cta px-4 py-2 text-sm font-medium text-brand-cta-foreground transition-colors hover:bg-brand-cta-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Volver a Productos
        </router-link>
        <router-link
          to="/admin/orders"
          class="inline-flex min-h-9 items-center justify-center rounded-md border border-brand-border bg-card px-4 py-2 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Ver historial general
        </router-link>
      </div>
    </div>

    <!-- Error recuperable de carga inicial -->
    <HistoryErrorState
      v-else-if="error"
      heading-tag="h1"
      :message="error"
      :retrying="refreshing"
      @retry="refreshTable"
    />

    <template v-else>
      <!-- Encabezado contextual del producto -->
      <div class="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div class="flex min-w-0 items-start gap-3.5">
          <div
            class="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted"
          >
            <img
              v-if="productCoverUrl && !imageFailed"
              :src="productCoverUrl"
              :alt="product?.nombre || 'Portada del producto'"
              class="h-full w-full object-cover"
              @error="imageFailed = true"
            />
            <Package v-else class="h-6 w-6 text-muted-foreground" aria-hidden="true" />
          </div>

          <div class="min-w-0">
            <h1 class="line-clamp-2 text-2xl font-bold tracking-tight text-foreground">
              {{ product ? `Pedidos de ${product.nombre}` : `Pedidos del producto #${productId}` }}
            </h1>

            <div class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
              <span v-if="product" class="font-medium text-foreground tabular-nums">
                Precio base: {{ formatCurrency(product.precio_base) }}
              </span>
              <span v-if="product && productCategory" aria-hidden="true">·</span>
              <span v-if="productCategory">{{ productCategory }}</span>
              <span
                v-if="product?.permite_modificaciones"
                class="inline-flex items-center rounded-full bg-brand-surface px-2.5 py-0.5 text-xs font-medium text-brand-ink ring-1 ring-inset ring-brand-border"
              >
                Personalizable
              </span>
              <span
                v-if="product?.requiere_anticipo"
                class="inline-flex items-center rounded-full bg-warning px-2.5 py-0.5 text-xs font-medium text-warning-foreground ring-1 ring-inset ring-warning-border"
              >
                Requiere anticipo
              </span>
            </div>

            <p
              v-if="pedidos.length > 0 || lastUpdatedLabel"
              class="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground tabular-nums"
            >
              <span v-if="pedidos.length > 0">{{ summaryText }}</span>
              <span v-if="pedidos.length > 0 && lastUpdatedLabel" aria-hidden="true">·</span>
              <span v-if="lastUpdatedLabel">{{ lastUpdatedLabel }}</span>
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <router-link
            v-if="product"
            :to="{ name: 'admin-product-edit', params: { id: product.id } }"
            class="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <Pencil class="h-3.5 w-3.5" aria-hidden="true" />
            Editar producto
          </router-link>

          <Button
            type="button"
            variant="outline"
            :disabled="refreshing"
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
      </div>

      <!-- Región viva para anunciar cambios de conteo al filtrar, paginar o actualizar -->
      <p v-if="pedidos.length > 0 || refreshAnnouncement" class="sr-only" aria-live="polite">
        {{ refreshAnnouncement || summaryText }}
      </p>

      <!-- Aviso no destructivo cuando falla una recarga o paginación teniendo datos visibles -->
      <div
        v-if="refreshError && (pedidos.length > 0 || product)"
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
        v-if="pedidos.length > 0"
        class="mb-6 space-y-3 rounded-lg border border-border bg-card p-4 shadow-xs"
      >
        <div class="flex flex-wrap items-center gap-3">
          <div class="relative min-w-[240px] flex-1">
            <label for="product-orders-search" class="sr-only">Buscar pedidos del producto</label>
            <Search
              class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="product-orders-search"
              v-model="searchQuery"
              type="search"
              placeholder="Buscar por cliente, #ID, referencia o estado..."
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
            <label for="product-orders-status-filter" class="sr-only">Filtrar por estado exacto</label>
            <select
              id="product-orders-status-filter"
              v-model="statusFilter"
              class="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Todos los estados</option>
              <option v-for="option in STATUS_OPTIONS" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>

            <label for="product-orders-sort-select" class="sr-only">Ordenar pedidos</label>
            <select
              id="product-orders-sort-select"
              v-model="selectedSortValue"
              class="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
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

        <p v-if="hasMore" class="text-xs text-muted-foreground tabular-nums">
          Filtros y conteos sobre los {{ pedidos.length }} pedidos cargados de {{ meta.total }}
          totales.
        </p>
      </div>

      <!-- Estado vacío sin pedidos -->
      <div
        v-if="pedidos.length === 0"
        class="rounded-lg border border-border bg-card p-8 text-center shadow-xs"
      >
        <p class="text-base font-medium text-foreground">
          Todavía no hay pedidos para este producto
        </p>
        <p class="mt-1 text-sm text-muted-foreground">
          Cuando algún cliente solicite o confirme este producto, su historial aparecerá aquí.
        </p>
        <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
          <router-link
            to="/admin/products"
            class="inline-flex min-h-9 items-center justify-center rounded-md bg-brand-cta px-4 py-2 text-sm font-medium text-brand-cta-foreground transition-colors hover:bg-brand-cta-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Volver a Productos
          </router-link>
          <router-link
            to="/admin/orders"
            class="inline-flex min-h-9 items-center justify-center rounded-md border border-brand-border bg-card px-4 py-2 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Ver historial general
          </router-link>
        </div>
      </div>

      <!-- Estado vacío tras aplicar filtros -->
      <div
        v-else-if="filteredPedidos.length === 0"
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
            Prueba otra búsqueda o limpia los filtros activos para ver todo el historial de este producto.
          </template>
        </p>
        <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button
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

      <!-- Tabla de pedidos + paginación -->
      <div v-else class="space-y-4">
        <div class="overflow-hidden rounded-lg border border-border bg-card shadow-xs">
          <OrdersDataTable
            v-model:sort="sort"
            :rows="filteredPedidos"
            :aria-label="tableAriaLabel"
            empty-message="No hay pedidos para este producto"
            sortable
            hide-category
          />
        </div>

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
      </div>
    </template>
  </div>
</template>
