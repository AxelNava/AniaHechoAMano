import { nextTick, reactive } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import ProductOrderHistoryView from "@/views/ProductOrderHistoryView.vue";
import { ProductApi } from "@/services/products/productApi";
import { ProductHistoryApi } from "@/services/history/productHistoryApi";
import { ApiError } from "@/services/http/apiClient";
import type {
  PaginatedResponseDto,
  PedidoHistorialListItemDto,
} from "@/types/orders/orderHistoryDto";
import type { ProductDto } from "@/types/products/ProductDto";

const mockRoute = reactive<{ params: { id: string } }>({
  params: { id: "249" },
});

vi.mock("vue-router", () => ({
  useRoute: () => mockRoute,
}));

const makeProduct = (overrides: Partial<ProductDto> = {}): ProductDto => ({
  id: 249,
  nombre: "Caja explosiva aniversario",
  descripcion: "Caja personalizada hecha a mano",
  precio_base: 650,
  categoria_id: 2,
  activo: true,
  permite_modificaciones: true,
  requiere_anticipo: true,
  componentes: [],
  imagenes: [
    {
      id: 10,
      url: "/uploads/caja.jpg",
      binario_url: "/productos/249/imagenes/10/binario",
      orden: 0,
      es_portada: true,
    },
  ],
  ...overrides,
});

const makeOrder = (
  overrides: Partial<PedidoHistorialListItemDto> = {},
): PedidoHistorialListItemDto => ({
  id: 101,
  cliente_id: 1,
  nombre: "Caja explosiva aniversario",
  referencia_publica: "ANIA-2026-101",
  seguimiento_token_publico: null,
  fecha_solicitud: "2026-04-15T12:00:00.000Z",
  fecha_entrega_solicitada: "2026-05-01",
  fecha_entrega_acordada: "2026-05-01T00:00:00.000Z",
  estado: "CONFIRMADO",
  retrasado: false,
  precio_final_total: 750,
  anticipo_pagado: 350,
  notas_admin: null,
  maps_url_omitida: false,
  entrega: null,
  cliente_nombre: "María López",
  producto_id: 249,
  categoria: "Papelería creativa",
  imagen_referencia_url: null,
  imagen_producto_id: 10,
  productos: [],
  ...overrides,
});

const mountedWrappers: VueWrapper[] = [];

const mountView = () => {
  const wrapper = mount(ProductOrderHistoryView, {
    global: {
      stubs: {
        RouterLink: {
          props: ["to"],
          template: `<a :href="typeof to === 'string' ? to : '#'" v-bind="$attrs"><slot /></a>`,
        },
      },
    },
  });
  mountedWrappers.push(wrapper);
  return wrapper;
};

describe("ProductOrderHistoryView", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockRoute.params.id = "249";
  });

  afterEach(() => {
    while (mountedWrappers.length > 0) {
      mountedWrappers.pop()?.unmount();
    }
  });

  it("muestra skeleton accesible mientras carga y luego el contexto del producto sin columna Categoría", async () => {
    let resolveProduct!: (val: ProductDto | null) => void;
    let resolveOrders!: (val: PaginatedResponseDto<PedidoHistorialListItemDto>) => void;

    vi.spyOn(ProductApi.prototype, "getProductById").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveProduct = resolve;
        }),
    );
    vi.spyOn(ProductHistoryApi.prototype, "getOrdersByProduct").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveOrders = resolve;
        }),
    );

    const wrapper = mountView();
    expect(wrapper.find('[role="status"]').exists()).toBe(true);

    resolveProduct(makeProduct());
    resolveOrders({
      data: [makeOrder()],
      meta: { page: 1, limit: 50, total: 1, total_pages: 1 },
    });
    await flushPromises();

    expect(wrapper.find('[role="status"]').exists()).toBe(false);
    expect(wrapper.text()).toContain("Caja explosiva aniversario");
    expect(wrapper.text()).toContain("Precio base:");
    expect(wrapper.text()).toContain("Personalizable");
    expect(wrapper.text()).toContain("Requiere anticipo");
    expect(wrapper.text()).toContain("Mostrando 1 de 1 pedido");
    expect(wrapper.find('nav[aria-label="Ruta de navegación"]').exists()).toBe(true);

    const table = wrapper.find('table[aria-label="Pedidos del producto Caja explosiva aniversario"]');
    expect(table.exists()).toBe(true);
    const headers = table.findAll("th").map((th) => th.text());
    expect(headers).not.toContain("Categoría");
  });

  it("valida route.params.id inválido sin disparar llamadas API y ofrece salida a Productos", async () => {
    mockRoute.params.id = "abc";
    const productSpy = vi.spyOn(ProductApi.prototype, "getProductById");
    const ordersSpy = vi.spyOn(ProductHistoryApi.prototype, "getOrdersByProduct");

    const wrapper = mountView();
    await flushPromises();

    expect(productSpy).not.toHaveBeenCalled();
    expect(ordersSpy).not.toHaveBeenCalled();
    expect(wrapper.find('[role="alert"]').text()).toContain("Identificador de producto no válido");
    expect(wrapper.find('a[href="/admin/products"]').exists()).toBe(true);
  });

  it("muestra salida clara a Productos cuando el producto no existe (404 / null)", async () => {
    vi.spyOn(ProductApi.prototype, "getProductById").mockResolvedValue(null);
    vi.spyOn(ProductHistoryApi.prototype, "getOrdersByProduct").mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 50, total: 0, total_pages: 0 },
    });

    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.find('[role="alert"]').text()).toContain("Producto no encontrado");
    expect(wrapper.find('a[href="/admin/products"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain("Reintentar");
  });

  it("recarga datos cuando cambia route.params.id sin desmontar la vista", async () => {
    const productSpy = vi
      .spyOn(ProductApi.prototype, "getProductById")
      .mockResolvedValueOnce(makeProduct({ id: 249, nombre: "Producto A" }))
      .mockResolvedValueOnce(makeProduct({ id: 250, nombre: "Producto B" }));
    const ordersSpy = vi
      .spyOn(ProductHistoryApi.prototype, "getOrdersByProduct")
      .mockResolvedValue({
        data: [makeOrder()],
        meta: { page: 1, limit: 50, total: 1, total_pages: 1 },
      });

    const wrapper = mountView();
    await flushPromises();
    expect(wrapper.text()).toContain("Producto A");

    mockRoute.params.id = "250";
    await nextTick();
    await flushPromises();

    expect(productSpy).toHaveBeenCalledWith(250);
    expect(ordersSpy).toHaveBeenCalledWith(250, expect.objectContaining({ page: 1, limit: 50 }));
    expect(wrapper.text()).toContain("Producto B");
  });

  it("soporta paginación incremental con 'Cargar más pedidos'", async () => {
    vi.spyOn(ProductApi.prototype, "getProductById").mockResolvedValue(makeProduct());
    const ordersSpy = vi
      .spyOn(ProductHistoryApi.prototype, "getOrdersByProduct")
      .mockResolvedValueOnce({
        data: [makeOrder({ id: 101, cliente_nombre: "Ana Uno" })],
        meta: { page: 1, limit: 1, total: 2, total_pages: 2 },
      })
      .mockResolvedValueOnce({
        data: [makeOrder({ id: 102, cliente_nombre: "Beto Dos" })],
        meta: { page: 2, limit: 1, total: 2, total_pages: 2 },
      });

    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.text()).toContain("Mostrando 1 de 1 cargados (2 totales)");
    const loadMoreBtn = wrapper
      .findAll("button")
      .find((btn) => btn.text().includes("Cargar más pedidos"));
    expect(loadMoreBtn).toBeDefined();

    await loadMoreBtn!.trigger("click");
    await flushPromises();

    expect(ordersSpy).toHaveBeenLastCalledWith(249, expect.objectContaining({ page: 2, limit: 1 }));
    expect(wrapper.text()).toContain("Ana Uno");
    expect(wrapper.text()).toContain("Beto Dos");
    expect(wrapper.text()).toContain("Mostrando 2 de 2 pedidos");
  });

  it("preserva la tabla cargada cuando falla Actualizar y muestra un aviso no destructivo", async () => {
    vi.spyOn(ProductApi.prototype, "getProductById").mockResolvedValue(makeProduct());
    vi.spyOn(ProductHistoryApi.prototype, "getOrdersByProduct")
      .mockResolvedValueOnce({
        data: [makeOrder({ id: 101, cliente_nombre: "Clara Visible" })],
        meta: { page: 1, limit: 50, total: 1, total_pages: 1 },
      })
      .mockRejectedValueOnce(new ApiError("Network error", null, null));

    const wrapper = mountView();
    await flushPromises();
    expect(wrapper.text()).toContain("Clara Visible");

    const refreshBtn = wrapper
      .findAll("button")
      .find((btn) => btn.text().trim() === "Actualizar");
    await refreshBtn!.trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("Clara Visible");
    expect(wrapper.find('[role="alert"]').text()).toContain("No pudimos conectar con el servidor");
  });

  it("filtra pedidos por chip rápido y búsqueda", async () => {
    vi.spyOn(ProductApi.prototype, "getProductById").mockResolvedValue(makeProduct());
    vi.spyOn(ProductHistoryApi.prototype, "getOrdersByProduct").mockResolvedValue({
      data: [
        makeOrder({ id: 101, cliente_nombre: "Elena Normal", retrasado: false }),
        makeOrder({ id: 102, cliente_nombre: "Sofía Urgente", retrasado: true }),
      ],
      meta: { page: 1, limit: 50, total: 2, total_pages: 1 },
    });

    const wrapper = mountView();
    await flushPromises();

    const delayedChip = wrapper
      .findAll("button")
      .find((btn) => btn.text().includes("Retrasados"));
    await delayedChip!.trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("Sofía Urgente");
    expect(wrapper.text()).not.toContain("Elena Normal");
  });

  it("sincroniza chip rápido y estado exacto evitando estados vacíos contradictorios", async () => {
    vi.spyOn(ProductApi.prototype, "getProductById").mockResolvedValue(makeProduct());
    vi.spyOn(ProductHistoryApi.prototype, "getOrdersByProduct").mockResolvedValue({
      data: [
        makeOrder({ id: 101, cliente_nombre: "Cliente Cotizando", estado: "COTIZANDO" }),
        makeOrder({ id: 102, cliente_nombre: "Cliente Entregado", estado: "ENTREGADO" }),
      ],
      meta: { page: 1, limit: 50, total: 2, total_pages: 1 },
    });

    const wrapper = mountView();
    await flushPromises();

    // Seleccionar chip "Por atender"
    const pendingChip = wrapper
      .findAll("button")
      .find((btn) => btn.text().includes("Por atender"));
    await pendingChip!.trigger("click");
    await flushPromises();
    expect(wrapper.text()).toContain("Cliente Cotizando");
    expect(wrapper.text()).not.toContain("Cliente Entregado");

    // Elegir estado incompatible "ENTREGADO" -> el chip vuelve a "Todos" y muestra el pedido
    const statusSelect = wrapper.find("#product-orders-status-filter");
    await statusSelect.setValue("ENTREGADO");
    await nextTick();
    expect(wrapper.text()).toContain("Cliente Entregado");
    expect(wrapper.text()).not.toContain("No encontramos pedidos con esos filtros");

    // Selector de orden oculto en escritorio (md:hidden)
    expect(wrapper.find("#product-orders-sort-select").classes()).toContain("md:hidden");
  });

  it("advierte cuando los filtros/conteos son parciales (hasMore) y confirma tras Actualizar", async () => {
    vi.spyOn(ProductApi.prototype, "getProductById").mockResolvedValue(makeProduct());
    vi.spyOn(ProductHistoryApi.prototype, "getOrdersByProduct").mockResolvedValue({
      data: [makeOrder({ id: 101 })],
      meta: { page: 1, limit: 1, total: 3, total_pages: 3 },
    });

    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.find("h1").text()).toBe("Pedidos de Caja explosiva aniversario");
    expect(wrapper.text()).toContain("Filtros y conteos sobre los 1 pedidos cargados de 3");

    const refreshBtn = wrapper
      .findAll("button")
      .find((btn) => btn.text().trim() === "Actualizar");
    await refreshBtn!.trigger("click");
    await flushPromises();

    expect(wrapper.text()).toMatch(/Actualizado \d{2}:\d{2}/);
  });

  it("renderiza h1 en el estado de error recuperable de carga inicial", async () => {
    vi.spyOn(ProductApi.prototype, "getProductById").mockResolvedValue(makeProduct());
    vi.spyOn(ProductHistoryApi.prototype, "getOrdersByProduct").mockRejectedValue(
      new ApiError("Server error", 500, null),
    );

    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.find("h1").exists()).toBe(true);
    expect(wrapper.find("h1").text()).toContain("No pudimos cargar el historial");
  });
});
