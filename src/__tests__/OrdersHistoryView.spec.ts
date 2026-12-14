import { describe, expect, it, vi, beforeEach } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import OrdersHistoryView from "@/views/OrdersHistoryView.vue";
import { OrdersApi } from "@/services/orders/ordersApi";
import type {
  PaginatedResponseDto,
  PedidoHistorialListItemDto,
} from "@/types/orders/orderHistoryDto";
import { getAnticipoResumen, getMonthKey, parseOrderDate } from "@/utils/orderDisplay";

const makeOrder = (
  overrides: Partial<PedidoHistorialListItemDto> = {},
): PedidoHistorialListItemDto => ({
  id: 101,
  cliente_id: 1,
  nombre: "Pastel floral personalizado",
  referencia_publica: "ANIA-2026-101",
  seguimiento_token_publico: null,
  fecha_solicitud: "2026-04-15T12:00:00.000Z",
  fecha_entrega_solicitada: "2026-05-01",
  fecha_entrega_acordada: "2026-05-01T00:00:00.000Z",
  estado: "CONFIRMADO",
  retrasado: false,
  precio_final_total: 1200,
  anticipo_pagado: 500,
  notas_admin: null,
  maps_url_omitida: false,
  entrega: null,
  cliente_nombre: "María López",
  producto_id: null,
  categoria: "Postres",
  imagen_referencia_url: null,
  imagen_producto_id: null,
  productos: [],
  ...overrides,
});

const mountView = () =>
  mount(OrdersHistoryView, {
    global: {
      stubs: {
        RouterLink: {
          props: ["to"],
          template: `<a :href="typeof to === 'string' ? to : '#'" v-bind="$attrs"><slot /></a>`,
        },
      },
    },
  });

describe("orderDisplay hardening", () => {
  it("normaliza fechas date-only y medianoche UTC al mes local correcto", () => {
    expect(getMonthKey("2026-05-01")).toBe("2026-05");
    expect(getMonthKey("2026-05-01T00:00:00.000Z")).toBe("2026-05");
    expect(parseOrderDate("2026-05-01T00:00:00.000Z").getDate()).toBe(1);
  });

  it("calcula correctamente el resumen de anticipo", () => {
    expect(
      getAnticipoResumen({
        precio_final_total: 1000,
        anticipo_pagado: 1000,
        estado: "CONFIRMADO",
      }),
    ).toEqual({ label: "Liquidado", tone: "paid" });

    expect(
      getAnticipoResumen({
        precio_final_total: 1000,
        anticipo_pagado: 400,
        estado: "EN_PROCESO",
      })?.tone,
    ).toBe("partial");

    expect(
      getAnticipoResumen({
        precio_final_total: 1000,
        anticipo_pagado: 0,
        estado: "ESPERANDO_ANTICIPO",
      }),
    ).toEqual({ label: "Sin anticipo", tone: "pending" });
  });
});

describe("OrdersHistoryView", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("muestra skeleton accesible mientras carga y luego renderiza señales de negocio", async () => {
    let resolveFetch!: (val: PaginatedResponseDto<PedidoHistorialListItemDto>) => void;
    vi.spyOn(OrdersApi.prototype, "getAllOrders").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const wrapper = mountView();
    expect(wrapper.find('[role="status"]').exists()).toBe(true);

    resolveFetch({
      data: [
        makeOrder({
          id: 101,
          referencia_publica: "ANIA-2026-101",
          anticipo_pagado: 500,
          precio_final_total: 1200,
          producto_id: 9,
          imagen_producto_id: 3,
        }),
        makeOrder({
          id: 102,
          nombre: "Piñata personalizada",
          cliente_nombre: "Carlos Ruiz",
          referencia_publica: "ANIA-2026-102",
          fecha_entrega_acordada: null,
          fecha_entrega_solicitada: "2026-05-15",
          estado: "COTIZANDO",
          precio_final_total: null,
          anticipo_pagado: 0,
        }),
      ],
      meta: { page: 1, limit: 50, total: 2, total_pages: 1 },
    });

    await flushPromises();

    expect(wrapper.find('[role="status"]').exists()).toBe(false);
    // Por defecto arranca en "En proceso" (#101 CONFIRMADO)
    const enProcesoBtn = wrapper
      .findAll('[role="group"] button')
      .find((btn) => btn.text().includes("En proceso"));
    expect(enProcesoBtn?.attributes("aria-pressed")).toBe("true");
    expect(wrapper.text()).toContain("ANIA-2026-101");
    expect(wrapper.text()).toContain("Anticipo:");
    expect(wrapper.text()).toContain("Catálogo");
    expect(wrapper.text()).not.toContain("Template");
    expect(wrapper.text()).not.toContain("ANIA-2026-102");

    // Al cambiar a "Todos" aparecen también los pedidos en cotización sin fecha acordada
    const todosBtn = wrapper
      .findAll('[role="group"] button')
      .find((btn) => btn.text().includes("Todos"));
    await todosBtn!.trigger("click");
    expect(wrapper.text()).toContain("Entrega deseada:");
    expect(wrapper.text()).toContain("Sin fecha de entrega");
    expect(wrapper.html()).toContain(
      "Solicitud personalizada enviada por el cliente. Requiere respuesta de Ania con precio y fecha estimada.",
    );

    const detailLinks = wrapper.findAll('a[aria-label*="Ver detalle del pedido #101"]');
    expect(detailLinks.length).toBeGreaterThan(0);
    expect(wrapper.find('table[aria-label*="Pedidos de"]').exists()).toBe(true);
  });

  it("filtra por búsqueda y chips rápidos, y soporta Cargar más con meta real", async () => {
    const spy = vi
      .spyOn(OrdersApi.prototype, "getAllOrders")
      .mockResolvedValueOnce({
        data: [
          makeOrder({ id: 1, cliente_nombre: "Ana Torres", estado: "ESPERANDO_ANTICIPO", anticipo_pagado: 0 }),
          makeOrder({ id: 2, cliente_nombre: "Luis Pérez", estado: "EN_PROCESO", retrasado: true }),
        ],
        meta: { page: 1, limit: 50, total: 3, total_pages: 2 },
      })
      .mockResolvedValueOnce({
        data: [makeOrder({ id: 3, cliente_nombre: "Sofía Gómez", estado: "ENTREGADO" })],
        meta: { page: 2, limit: 50, total: 3, total_pages: 2 },
      });

    const wrapper = mountView();
    await flushPromises();

    // Por defecto muestra solo "En proceso" (1 de 2 cargados, 3 totales)
    expect(wrapper.text()).toContain("Mostrando 1 de 2 cargados (3 totales)");

    const chipButtons = wrapper.findAll('[role="group"] button');
    expect(chipButtons).toHaveLength(4);

    const retrasadosBtn = wrapper
      .findAll("button")
      .find((btn) => btn.text().includes("Retrasados"));
    expect(retrasadosBtn).toBeDefined();
    await retrasadosBtn!.trigger("click");
    expect(wrapper.text()).toContain("Luis Pérez");
    expect(wrapper.text()).not.toContain("Ana Torres");

    const todosBtn = wrapper.findAll("button").find((btn) => btn.text().includes("Todos"));
    await todosBtn!.trigger("click");
    expect(wrapper.text()).toContain("Mostrando 2 de 2 cargados (3 totales)");

    const searchInput = wrapper.find("#orders-search");
    await searchInput.setValue("Inexistente");
    expect(wrapper.text()).toContain("No encontramos pedidos con esos filtros");
    // Incluso en vacío filtrado, Cargar más sigue visible si hasMore es true
    const loadMoreFromEmpty = wrapper
      .findAll("button")
      .find((btn) => btn.text().includes("Cargar más pedidos"));
    expect(loadMoreFromEmpty).toBeDefined();

    await searchInput.setValue("");

    const loadMoreBtn = wrapper
      .findAll("button")
      .find((btn) => btn.text().includes("Cargar más pedidos"));
    expect(loadMoreBtn).toBeDefined();
    await loadMoreBtn!.trigger("click");
    await flushPromises();

    expect(spy).toHaveBeenCalledTimes(2);
    expect(wrapper.text()).toContain("Sofía Gómez");
    expect(wrapper.text()).toContain("Mostrando 3 de 3");
  });

  it("conserva los pedidos cargados cuando falla Actualizar y muestra aviso inline", async () => {
    vi.spyOn(OrdersApi.prototype, "getAllOrders")
      .mockResolvedValueOnce({
        data: [makeOrder({ id: 10, cliente_nombre: "Elena Morales" })],
        meta: { page: 1, limit: 50, total: 1, total_pages: 1 },
      })
      .mockRejectedValueOnce(new Error("Network error"));

    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.text()).toContain("Elena Morales");

    const refreshBtn = wrapper.findAll("button").find((btn) => btn.text().includes("Actualizar"));
    await refreshBtn!.trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("Elena Morales");
    expect(wrapper.find('[role="alert"]').text()).toContain("No pudimos actualizar los pedidos");
  });

  it("mantiene encabezados mensuales cronológicos fijos al ordenar por precio y reintenta loadMore", async () => {
    const spy = vi
      .spyOn(OrdersApi.prototype, "getAllOrders")
      .mockResolvedValueOnce({
        data: [
          makeOrder({
            id: 21,
            nombre: "Pedido Abril Caro",
            fecha_entrega_acordada: "2026-04-10T00:00:00.000Z",
            precio_final_total: 5000,
          }),
          makeOrder({
            id: 22,
            nombre: "Pedido Mayo Barato",
            fecha_entrega_acordada: "2026-05-12T00:00:00.000Z",
            precio_final_total: 400,
          }),
          makeOrder({
            id: 23,
            nombre: "Pedido Sin Fecha",
            fecha_entrega_acordada: null,
            estado: "COTIZANDO",
            precio_final_total: null,
          }),
        ],
        meta: { page: 1, limit: 50, total: 60, total_pages: 2 },
      })
      .mockRejectedValueOnce(new Error("Load more failed"))
      .mockResolvedValueOnce({
        data: [
          makeOrder({
            id: 24,
            nombre: "Pedido Página 2",
            fecha_entrega_acordada: "2026-03-10T00:00:00.000Z",
            estado: "ENTREGADO",
          }),
        ],
        meta: { page: 2, limit: 50, total: 60, total_pages: 2 },
      });

    const wrapper = mountView();
    await flushPromises();

    // Cambiar a "Todos" para incluir el pedido en COTIZANDO sin fecha junto a los de Abril y Mayo
    const todosBtn = wrapper
      .findAll('[role="group"] button')
      .find((btn) => btn.text().includes("Todos"));
    await todosBtn!.trigger("click");

    // Ordenar por precio mayor a menor NO debe mover Abril por encima de Mayo ni desplazar Sin fecha
    await wrapper.find("#orders-sort-select").setValue("precio_final_total:desc");
    const headings = wrapper.findAll("h2").map((h) => h.text());
    expect(headings[0]).toBe("Sin fecha de entrega");
    expect(headings[1].toLowerCase()).toContain("mayo");
    expect(headings[2].toLowerCase()).toContain("abril");

    // Fallar loadMore y pulsar Reintentar debe reintentar page=2 (no refreshTable page=1)
    const loadMoreBtn = wrapper
      .findAll("button")
      .find((btn) => btn.text().includes("Cargar más pedidos"));
    await loadMoreBtn!.trigger("click");
    await flushPromises();

    expect(wrapper.find('[role="alert"]').text()).toContain("No pudimos cargar más pedidos");
    const retryBtn = wrapper
      .find('[role="alert"]')
      .findAll("button")
      .find((btn) => btn.text().includes("Reintentar"));
    await retryBtn!.trigger("click");
    await flushPromises();

    expect(spy).toHaveBeenLastCalledWith({ page: 2, limit: 50 });
    expect(wrapper.text()).toContain("Pedido Página 2");
  });
});
