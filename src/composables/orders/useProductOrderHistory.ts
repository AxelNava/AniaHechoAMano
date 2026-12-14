import { computed, ref, watch, type Ref } from "vue";
import { ApiError } from "@/services/http/apiClient";
import { ProductApi } from "@/services/products/productApi";
import { ProductHistoryApi } from "@/services/history/productHistoryApi";
import {
  compareOrdersBySort,
  matchesQuickFilter,
  normalizeSearchText,
  type OrdersFailedAction,
  type OrdersQuickFilter,
} from "@/composables/orders/useOrdersHistory";
import type { DataTableSort } from "@/components/ui/data-table/types";
import type {
  PaginationMetaDto,
  PedidoHistorialListItemDto,
} from "@/types/orders/orderHistoryDto";
import type { ProductDto } from "@/types/products/ProductDto";
import { getClienteNombre, getEstadoLabel } from "@/utils/orderDisplay";

export type ProductHistoryErrorKind = "invalid" | "not_found" | "load_error" | null;

export const DEFAULT_PRODUCT_HISTORY_FILTER: OrdersQuickFilter = "todos";
const DEFAULT_PAGE_SIZE = 50;

const POR_ATENDER_STATUSES = new Set([
  "COTIZANDO",
  "PENDIENTE_CONFIRMACION",
  "ESPERANDO_ANTICIPO",
]);
const EN_PROCESO_STATUSES = new Set(["CONFIRMADO", "EN_PROCESO", "TERMINADO"]);
const TERMINAL_STATUSES = new Set(["ENTREGADO", "CANCELADO"]);

export const isStatusCompatibleWithQuickFilter = (
  status: string,
  filter: OrdersQuickFilter,
): boolean => {
  if (!status || filter === "todos") return true;
  if (filter === "por_atender") return POR_ATENDER_STATUSES.has(status);
  if (filter === "en_proceso") return EN_PROCESO_STATUSES.has(status);
  if (filter === "retrasados") return !TERMINAL_STATUSES.has(status);
  return true;
};

const formatTimeHHMM = (date: Date): string =>
  date.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false });

const isNotFoundError = (err: unknown): boolean =>
  err instanceof ApiError && (err.status === 404 || err.problem?.code === "NOT_FOUND");

const describeApiError = (err: unknown, fallback: string): string => {
  if (err instanceof ApiError) {
    if (err.status === 401 || err.status === 403) {
      return "Tu sesión no tiene permisos o expiró. Inicia sesión de nuevo e inténtalo otra vez.";
    }
    if (err.status === null) {
      return "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";
    }
    if (err.status >= 500) {
      return "El servidor tuvo un problema temporal al consultar los pedidos. Inténtalo de nuevo en unos momentos.";
    }
  }
  return fallback;
};

export function useProductOrderHistory(
  rawProductId: Ref<unknown>,
  productApi: Pick<ProductApi, "getProductById"> = new ProductApi(),
  productHistoryApi: Pick<ProductHistoryApi, "getOrdersByProduct"> = new ProductHistoryApi(),
) {
  const productId = computed(() => {
    const raw = rawProductId.value;
    if (typeof raw === "number") return raw;
    if (typeof raw === "string" && raw.trim() !== "") return Number(raw);
    return Number.NaN;
  });

  const isValidProductId = computed(
    () => Number.isInteger(productId.value) && productId.value > 0,
  );

  const loading = ref(true);
  const refreshing = ref(false);
  const loadingMore = ref(false);
  const error = ref("");
  const errorKind = ref<ProductHistoryErrorKind>(null);
  const refreshError = ref("");
  const lastFailedAction = ref<OrdersFailedAction>(null);
  const lastUpdatedAt = ref<Date | null>(null);
  const refreshAnnouncement = ref("");

  const product = ref<ProductDto | null>(null);
  const pedidos = ref<PedidoHistorialListItemDto[]>([]);
  const meta = ref<PaginationMetaDto>({
    page: 1,
    limit: DEFAULT_PAGE_SIZE,
    total: 0,
    total_pages: 0,
  });

  const searchQuery = ref("");
  const activeFilter = ref<OrdersQuickFilter>(DEFAULT_PRODUCT_HISTORY_FILTER);
  const statusFilter = ref("");
  const sort = ref<DataTableSort | null>(null);

  let requestSeq = 0;

  const mergeOrders = (incoming: PedidoHistorialListItemDto[], append: boolean) => {
    if (!append) {
      pedidos.value = incoming;
      return;
    }

    const seen = new Set(pedidos.value.map((item) => item.id));
    const next = [...pedidos.value];
    for (const item of incoming) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        next.push(item);
      }
    }
    pedidos.value = next;
  };

  const resetStateForInvalidId = () => {
    loading.value = false;
    refreshing.value = false;
    loadingMore.value = false;
    product.value = null;
    pedidos.value = [];
    meta.value = { page: 1, limit: DEFAULT_PAGE_SIZE, total: 0, total_pages: 0 };
    errorKind.value = "invalid";
    error.value =
      "El identificador de producto en la dirección no es válido. Regresa al catálogo para elegir un producto.";
    refreshError.value = "";
    lastFailedAction.value = null;
  };

  const fetchProductAndOrders = async () => {
    if (!isValidProductId.value) {
      resetStateForInvalidId();
      return;
    }

    const seq = ++requestSeq;
    const id = productId.value;

    loading.value = true;
    error.value = "";
    errorKind.value = null;
    refreshError.value = "";
    lastFailedAction.value = null;

    const [productResult, ordersResult] = await Promise.allSettled([
      productApi.getProductById(id),
      productHistoryApi.getOrdersByProduct(id, {
        page: 1,
        limit: DEFAULT_PAGE_SIZE,
        sort: "fecha_solicitud_desc",
      }),
    ]);

    if (seq !== requestSeq) return;

    const productNotFound =
      (productResult.status === "fulfilled" && !productResult.value) ||
      (productResult.status === "rejected" && isNotFoundError(productResult.reason));

    if (productNotFound) {
      product.value = null;
      pedidos.value = [];
      meta.value = { page: 1, limit: DEFAULT_PAGE_SIZE, total: 0, total_pages: 0 };
      errorKind.value = "not_found";
      error.value =
        "No encontramos este producto. Es posible que haya sido eliminado o que el enlace esté desactualizado.";
      loading.value = false;
      return;
    }

    if (productResult.status === "fulfilled") {
      product.value = productResult.value;
    } else {
      product.value = null;
    }

    if (ordersResult.status === "fulfilled") {
      meta.value = ordersResult.value.meta;
      mergeOrders(ordersResult.value.data, false);

      if (productResult.status === "rejected") {
        refreshError.value = describeApiError(
          productResult.reason,
          "Mostramos los pedidos, pero no pudimos cargar los detalles del producto.",
        );
        lastFailedAction.value = "refresh";
      }
    } else {
      pedidos.value = [];
      meta.value = { page: 1, limit: DEFAULT_PAGE_SIZE, total: 0, total_pages: 0 };
      errorKind.value = isNotFoundError(ordersResult.reason) ? "not_found" : "load_error";
      error.value =
        errorKind.value === "not_found"
          ? "No encontramos el historial de este producto."
          : describeApiError(
              ordersResult.reason,
              "No pudimos obtener el historial de pedidos de este producto. Revisa tu conexión e inténtalo de nuevo.",
            );
    }

    loading.value = false;
  };

  const refreshTable = async () => {
    if (!isValidProductId.value) {
      resetStateForInvalidId();
      return;
    }

    const seq = ++requestSeq;
    const id = productId.value;
    const hadData = pedidos.value.length > 0 || product.value !== null;

    refreshing.value = true;
    refreshError.value = "";
    lastFailedAction.value = null;
    if (!hadData) {
      error.value = "";
      errorKind.value = null;
    }

    const targetLimit = Math.max(DEFAULT_PAGE_SIZE, pedidos.value.length);
    const [productResult, ordersResult] = await Promise.allSettled([
      productApi.getProductById(id),
      productHistoryApi.getOrdersByProduct(id, {
        page: 1,
        limit: targetLimit,
        sort: "fecha_solicitud_desc",
      }),
    ]);

    if (seq !== requestSeq) return;

    if (productResult.status === "fulfilled" && productResult.value) {
      product.value = productResult.value;
    }

    if (ordersResult.status === "fulfilled") {
      const productNotFound =
        (productResult.status === "fulfilled" && !productResult.value) ||
        (productResult.status === "rejected" && isNotFoundError(productResult.reason));

      if (productNotFound && !hadData) {
        product.value = null;
        pedidos.value = [];
        errorKind.value = "not_found";
        error.value =
          "No encontramos este producto. Es posible que haya sido eliminado o que el enlace esté desactualizado.";
      } else {
        meta.value = ordersResult.value.meta;
        mergeOrders(ordersResult.value.data, false);
        error.value = "";
        errorKind.value = null;
        const now = new Date();
        lastUpdatedAt.value = now;
        refreshAnnouncement.value = `Historial actualizado a las ${formatTimeHHMM(now)}`;
        if (productResult.status === "rejected") {
          refreshError.value = describeApiError(
            productResult.reason,
            "Actualizamos los pedidos, pero no pudimos recargar los datos del producto.",
          );
          lastFailedAction.value = "refresh";
        }
      }
    } else {
      const message = describeApiError(
        ordersResult.reason,
        "No pudimos actualizar los pedidos. Mostramos la última lista cargada; inténtalo de nuevo.",
      );
      if (hadData) {
        refreshError.value = message;
        lastFailedAction.value = "refresh";
      } else {
        errorKind.value = isNotFoundError(ordersResult.reason) ? "not_found" : "load_error";
        error.value = message;
      }
    }

    refreshing.value = false;
  };

  const hasMore = computed(
    () =>
      pedidos.value.length < meta.value.total ||
      (meta.value.total_pages > 0 && meta.value.page < meta.value.total_pages),
  );

  const loadMore = async () => {
    if (!isValidProductId.value || loadingMore.value || !hasMore.value) return;

    const seq = requestSeq;
    loadingMore.value = true;
    refreshError.value = "";
    lastFailedAction.value = null;

    try {
      const response = await productHistoryApi.getOrdersByProduct(productId.value, {
        page: meta.value.page + 1,
        limit: meta.value.limit || DEFAULT_PAGE_SIZE,
        sort: "fecha_solicitud_desc",
      });
      if (seq !== requestSeq) return;
      meta.value = response.meta;
      mergeOrders(response.data, true);
    } catch (err) {
      if (seq !== requestSeq) return;
      refreshError.value = describeApiError(
        err,
        "No pudimos cargar más pedidos de este producto. Inténtalo de nuevo.",
      );
      lastFailedAction.value = "loadMore";
    } finally {
      if (seq === requestSeq) {
        loadingMore.value = false;
      }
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
    activeFilter.value = DEFAULT_PRODUCT_HISTORY_FILTER;
    statusFilter.value = "";
    sort.value = null;
  };

  const filterCounts = computed<Record<OrdersQuickFilter, number>>(() => ({
    todos: pedidos.value.length,
    por_atender: pedidos.value.filter((p) => matchesQuickFilter(p, "por_atender")).length,
    en_proceso: pedidos.value.filter((p) => matchesQuickFilter(p, "en_proceso")).length,
    retrasados: pedidos.value.filter((p) => matchesQuickFilter(p, "retrasados")).length,
  }));

  const hasActiveFilters = computed(
    () =>
      activeFilter.value !== DEFAULT_PRODUCT_HISTORY_FILTER ||
      statusFilter.value !== "" ||
      searchQuery.value.trim().length > 0 ||
      sort.value !== null,
  );

  const filteredPedidos = computed(() => {
    const query = normalizeSearchText(searchQuery.value);
    const filtered = pedidos.value.filter((pedido) => {
      if (!matchesQuickFilter(pedido, activeFilter.value)) return false;
      if (statusFilter.value && pedido.estado !== statusFilter.value) return false;
      if (!query) return true;

      const haystack = normalizeSearchText(
        [
          pedido.nombre ?? "",
          getClienteNombre(pedido),
          String(pedido.id),
          `#${pedido.id}`,
          pedido.referencia_publica ?? "",
          getEstadoLabel(pedido.estado),
        ].join(" "),
      );

      return haystack.includes(query);
    });

    const activeSort = sort.value;
    if (!activeSort) return filtered;

    return [...filtered].sort((a, b) => compareOrdersBySort(a, b, activeSort));
  });

  const lastUpdatedLabel = computed(() =>
    lastUpdatedAt.value ? `Actualizado ${formatTimeHHMM(lastUpdatedAt.value)}` : "",
  );

  watch(statusFilter, (nextStatus) => {
    if (nextStatus && !isStatusCompatibleWithQuickFilter(nextStatus, activeFilter.value)) {
      activeFilter.value = "todos";
    }
  });

  watch(activeFilter, (nextFilter) => {
    if (statusFilter.value && !isStatusCompatibleWithQuickFilter(statusFilter.value, nextFilter)) {
      statusFilter.value = "";
    }
  });

  watch(
    () => rawProductId.value,
    () => {
      product.value = null;
      pedidos.value = [];
      meta.value = { page: 1, limit: DEFAULT_PAGE_SIZE, total: 0, total_pages: 0 };
      lastUpdatedAt.value = null;
      refreshAnnouncement.value = "";
      clearFilters();
      void fetchProductAndOrders();
    },
    { immediate: true },
  );

  return {
    productId,
    isValidProductId,
    loading,
    refreshing,
    loadingMore,
    error,
    errorKind,
    refreshError,
    lastFailedAction,
    lastUpdatedAt,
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
    fetchProductAndOrders,
    refreshTable,
    loadMore,
    retryLastFailedAction,
    dismissRefreshError,
    clearFilters,
  };
}
