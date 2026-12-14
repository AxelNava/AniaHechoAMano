import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { OrdersApi } from "@/services/orders/ordersApi";
import type { DataTableSort } from "@/components/ui/data-table/types";
import type {
  PaginationMetaDto,
  PedidoHistorialListItemDto,
} from "@/types/orders/orderHistoryDto";
import {
  getClienteNombre,
  getEstadoLabel,
  getMonthKey,
  getMonthLabel,
  parseOrderDate,
} from "@/utils/orderDisplay";

export type OrdersQuickFilter = "todos" | "por_atender" | "en_proceso" | "retrasados";

export type OrdersFailedAction = "refresh" | "loadMore" | null;

export interface OrdersMonthGroup {
  key: string;
  label: string;
  pedidos: PedidoHistorialListItemDto[];
}

export const DEFAULT_QUICK_FILTER: OrdersQuickFilter = "en_proceso";

const DEFAULT_PAGE_SIZE = 50;
const VALID_QUICK_FILTERS = new Set<OrdersQuickFilter>([
  "todos",
  "por_atender",
  "en_proceso",
  "retrasados",
]);

export const normalizeSearchText = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export const matchesQuickFilter = (
  pedido: PedidoHistorialListItemDto,
  filter: OrdersQuickFilter,
): boolean => {
  switch (filter) {
    case "por_atender":
      return (
        pedido.estado === "COTIZANDO" ||
        pedido.estado === "PENDIENTE_CONFIRMACION" ||
        pedido.estado === "ESPERANDO_ANTICIPO"
      );
    case "en_proceso":
      return (
        pedido.estado === "CONFIRMADO" ||
        pedido.estado === "EN_PROCESO" ||
        pedido.estado === "TERMINADO"
      );
    case "retrasados":
      return Boolean(pedido.retrasado);
    case "todos":
    default:
      return true;
  }
};

const compareNullableDates = (a: string | null, b: string | null): number => {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return parseOrderDate(a).getTime() - parseOrderDate(b).getTime();
};

const compareNullableNumbers = (a: number | null, b: number | null): number => {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return Number(a) - Number(b);
};

export const compareOrdersBySort = (
  a: PedidoHistorialListItemDto,
  b: PedidoHistorialListItemDto,
  sort: DataTableSort,
): number => {
  let result = 0;

  switch (sort.key) {
    case "fecha_entrega_acordada":
      result = compareNullableDates(a.fecha_entrega_acordada, b.fecha_entrega_acordada);
      break;
    case "precio_final_total":
      result = compareNullableNumbers(a.precio_final_total, b.precio_final_total);
      break;
    case "cliente_nombre":
      result = getClienteNombre(a).localeCompare(getClienteNombre(b), "es-MX");
      break;
    case "estado":
      result = getEstadoLabel(a.estado).localeCompare(getEstadoLabel(b.estado), "es-MX");
      break;
    case "id":
    default:
      result = a.id - b.id;
      break;
  }

  return sort.direction === "asc" ? result : -result;
};

const parseSortQuery = (raw: unknown): DataTableSort | null => {
  if (typeof raw !== "string" || !raw.includes(":")) return null;
  const [key, direction] = raw.split(":");
  if (!key || (direction !== "asc" && direction !== "desc")) return null;
  return { key, direction };
};

export function useOrdersHistory(ordersApi: Pick<OrdersApi, "getAllOrders"> = new OrdersApi()) {
  const route = useRoute();
  const router = useRouter();

  const loading = ref(true);
  const refreshing = ref(false);
  const loadingMore = ref(false);
  const error = ref("");
  const refreshError = ref("");
  const lastFailedAction = ref<OrdersFailedAction>(null);

  const pedidos = ref<PedidoHistorialListItemDto[]>([]);
  const meta = ref<PaginationMetaDto>({
    page: 1,
    limit: DEFAULT_PAGE_SIZE,
    total: 0,
    total_pages: 0,
  });

  const initialQuery = route?.query ?? {};
  const initialFilter =
    typeof initialQuery.filtro === "string" &&
    VALID_QUICK_FILTERS.has(initialQuery.filtro as OrdersQuickFilter)
      ? (initialQuery.filtro as OrdersQuickFilter)
      : DEFAULT_QUICK_FILTER;

  const searchQuery = ref(typeof initialQuery.q === "string" ? initialQuery.q : "");
  const activeFilter = ref<OrdersQuickFilter>(initialFilter);
  const statusFilter = ref(typeof initialQuery.estado === "string" ? initialQuery.estado : "");
  const sort = ref<DataTableSort | null>(parseSortQuery(initialQuery.orden));

  if (route && router) {
    watch(
      [searchQuery, activeFilter, statusFilter, sort],
      ([q, filtro, estado, activeSort]) => {
        const nextQuery: Record<string, string> = {};
        if (q.trim()) nextQuery.q = q.trim();
        if (filtro !== DEFAULT_QUICK_FILTER) nextQuery.filtro = filtro;
        if (estado) nextQuery.estado = estado;
        if (activeSort) nextQuery.orden = `${activeSort.key}:${activeSort.direction}`;

        const currentQ = typeof route.query.q === "string" ? route.query.q : "";
        const currentFiltro = typeof route.query.filtro === "string" ? route.query.filtro : "";
        const currentEstado = typeof route.query.estado === "string" ? route.query.estado : "";
        const currentOrden = typeof route.query.orden === "string" ? route.query.orden : "";

        if (
          currentQ === (nextQuery.q ?? "") &&
          currentFiltro === (nextQuery.filtro ?? "") &&
          currentEstado === (nextQuery.estado ?? "") &&
          currentOrden === (nextQuery.orden ?? "")
        ) {
          return;
        }

        void router.replace({ query: nextQuery });
      },
      { deep: true },
    );
  }

  const loadPage = async (page: number, limit: number, append: boolean) => {
    const response = await ordersApi.getAllOrders({ page, limit });
    meta.value = response.meta;

    if (!append) {
      pedidos.value = response.data;
      return;
    }

    const seen = new Set(pedidos.value.map((item) => item.id));
    const next = [...pedidos.value];
    for (const item of response.data) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        next.push(item);
      }
    }
    pedidos.value = next;
  };

  const fetchPedidos = async () => {
    loading.value = true;
    error.value = "";
    refreshError.value = "";
    lastFailedAction.value = null;
    try {
      await loadPage(1, DEFAULT_PAGE_SIZE, false);
    } catch {
      error.value =
        "No pudimos obtener el historial de pedidos. Revisa tu conexión e inténtalo de nuevo.";
    } finally {
      loading.value = false;
    }
  };

  const refreshTable = async () => {
    refreshing.value = true;
    refreshError.value = "";
    lastFailedAction.value = null;
    const hadData = pedidos.value.length > 0;
    if (!hadData) {
      error.value = "";
    }

    try {
      const targetLimit = Math.max(DEFAULT_PAGE_SIZE, pedidos.value.length);
      await loadPage(1, targetLimit, false);
      error.value = "";
    } catch {
      const message =
        "No pudimos actualizar los pedidos. Mostramos la última lista cargada; inténtalo de nuevo.";
      if (hadData) {
        refreshError.value = message;
        lastFailedAction.value = "refresh";
      } else {
        error.value = message;
      }
    } finally {
      refreshing.value = false;
    }
  };

  const loadMore = async () => {
    if (loadingMore.value || !hasMore.value) return;
    loadingMore.value = true;
    refreshError.value = "";
    lastFailedAction.value = null;
    try {
      await loadPage(meta.value.page + 1, meta.value.limit || DEFAULT_PAGE_SIZE, true);
    } catch {
      refreshError.value = "No pudimos cargar más pedidos. Inténtalo de nuevo.";
      lastFailedAction.value = "loadMore";
    } finally {
      loadingMore.value = false;
    }
  };

  const retryLastFailedAction = async () => {
    if (lastFailedAction.value === "loadMore") {
      await loadMore();
      return;
    }
    await refreshTable();
  };

  const dismissRefreshError = () => {
    refreshError.value = "";
    lastFailedAction.value = null;
  };

  const clearFilters = () => {
    searchQuery.value = "";
    activeFilter.value = DEFAULT_QUICK_FILTER;
    statusFilter.value = "";
    sort.value = null;
  };

  const hasMore = computed(
    () =>
      pedidos.value.length < meta.value.total ||
      (meta.value.total_pages > 0 && meta.value.page < meta.value.total_pages),
  );

  const filterCounts = computed<Record<OrdersQuickFilter, number>>(() => ({
    todos: pedidos.value.length,
    por_atender: pedidos.value.filter((p) => matchesQuickFilter(p, "por_atender")).length,
    en_proceso: pedidos.value.filter((p) => matchesQuickFilter(p, "en_proceso")).length,
    retrasados: pedidos.value.filter((p) => matchesQuickFilter(p, "retrasados")).length,
  }));

  const hasActiveFilters = computed(
    () =>
      activeFilter.value !== DEFAULT_QUICK_FILTER ||
      statusFilter.value !== "" ||
      searchQuery.value.trim().length > 0 ||
      sort.value !== null,
  );

  const filteredPedidos = computed(() => {
    const query = normalizeSearchText(searchQuery.value);
    return pedidos.value.filter((pedido) => {
      if (!matchesQuickFilter(pedido, activeFilter.value)) {
        return false;
      }
      if (statusFilter.value && pedido.estado !== statusFilter.value) {
        return false;
      }
      if (!query) return true;

      const haystack = normalizeSearchText(
        [
          pedido.nombre ?? "",
          getClienteNombre(pedido),
          String(pedido.id),
          `#${pedido.id}`,
          pedido.referencia_publica ?? "",
          pedido.categoria ?? "",
          getEstadoLabel(pedido.estado),
        ].join(" "),
      );

      return haystack.includes(query);
    });
  });

  // Agrupa primero por mes en orden cronológico fijo ("Sin fecha de entrega"
  // fijado arriba y luego YYYY-MM descendente) y ordena las filas DENTRO de cada
  // mes para que los encabezados mensuales nunca se desordenen al ordenar por
  // precio, cliente o estado.
  const gruposPorMes = computed<OrdersMonthGroup[]>(() => {
    const grupos = new Map<string, OrdersMonthGroup>();
    for (const pedido of filteredPedidos.value) {
      const fecha = pedido.fecha_entrega_acordada;
      const key = fecha ? getMonthKey(fecha) : "sin-fecha";
      if (!grupos.has(key)) {
        grupos.set(key, {
          key,
          label: fecha ? getMonthLabel(fecha) : "Sin fecha de entrega",
          pedidos: [],
        });
      }
      grupos.get(key)!.pedidos.push(pedido);
    }

    const orderedGroups = [...grupos.values()].sort((a, b) => {
      if (a.key === "sin-fecha") return -1;
      if (b.key === "sin-fecha") return 1;
      return b.key.localeCompare(a.key);
    });

    const activeSort = sort.value;
    if (!activeSort) {
      return orderedGroups;
    }

    return orderedGroups.map((grupo) => ({
      ...grupo,
      pedidos: [...grupo.pedidos].sort((a, b) => compareOrdersBySort(a, b, activeSort)),
    }));
  });

  return {
    loading,
    refreshing,
    loadingMore,
    error,
    refreshError,
    lastFailedAction,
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
  };
}
