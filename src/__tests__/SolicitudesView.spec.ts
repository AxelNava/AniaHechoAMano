import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import type { PedidoHistorialListItemDto } from "@/types/orders/orderHistoryDto";

const { getAllOrders, confirmarPedido, getContacto, evaluarDisponibilidad, replaceMock, toastError, toastSuccess } =
  vi.hoisted(() => ({
    getAllOrders: vi.fn(),
    confirmarPedido: vi.fn(),
    getContacto: vi.fn(),
    evaluarDisponibilidad: vi.fn(),
    replaceMock: vi.fn(),
    toastError: vi.fn(),
    toastSuccess: vi.fn(),
  }));

vi.mock("vue-router", () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ replace: replaceMock }),
}));

vi.mock("@/services/orders/ordersApi", () => ({
  OrdersApi: class {
    getAllOrders = getAllOrders;
    confirmarPedido = confirmarPedido;
  },
}));

vi.mock("@/services/config/configApi", () => ({
  configApi: {
    getContacto,
  },
}));

vi.mock("@/services/disponibilidad/disponibilidadApi", () => ({
  disponibilidadApi: {
    getDias: vi.fn().mockResolvedValue(null),
    evaluar: evaluarDisponibilidad,
  },
}));

vi.mock("vue-sonner", () => ({
  toast: { error: toastError, success: toastSuccess },
}));

import SolicitudesView from "@/views/SolicitudesView.vue";

const crearPedido = (
  over: Partial<PedidoHistorialListItemDto> = {},
): PedidoHistorialListItemDto => ({
  id: 1,
  cliente_id: 10,
  nombre: null,
  referencia_publica: "AHM-2026-0001",
  seguimiento_token_publico: null,
  fecha_solicitud: "2026-07-01T12:00:00.000Z",
  fecha_entrega_solicitada: "2026-07-20T00:00:00.000Z",
  fecha_entrega_acordada: null,
  estado: "PENDIENTE_CONFIRMACION",
  retrasado: false,
  precio_final_total: 450,
  anticipo_pagado: 0,
  notas_admin: null,
  maps_url_omitida: false,
  entrega: {
    id: 1,
    calle: "Calle 10",
    numero_casa: "123",
    referencia: null,
    municipio: "Mérida",
    maps_url: null,
    notas: null,
  },
  cliente: { nombre: "Ana Pérez" },
  producto_id: null,
  categoria: null,
  imagen_referencia_url: null,
  imagen_producto_id: null,
  productos: [
    {
      id: 101,
      descripcion_cliente: "Piñata clásica de estrella",
      es_modificacion: false,
      precio_estimado_ia: null,
      precio_fijado_admin: 450,
      tiempo_total_estimado_minutos: 60,
      foto_referencia_url: null,
      imagenes: [],
      componentes: [],
    },
  ],
  ...over,
});

const mountView = () =>
  mount(SolicitudesView, {
    global: {
      stubs: {
        RouterLink: {
          props: ["to"],
          template: '<a :data-to="JSON.stringify(to)"><slot /></a>',
        },
        DisponibilidadCalendar: {
          props: ["cargando"],
          template: '<div data-test="disponibilidad-calendar" :data-cargando="String(cargando)" />',
        },
        Dialog: {
          props: ["open"],
          template: '<div v-if="open" data-test="dialog"><slot /></div>',
        },
        DialogContent: { template: "<div><slot /></div>" },
        DialogHeader: { template: "<div><slot /></div>" },
        DialogTitle: { template: "<h2><slot /></h2>" },
        DialogDescription: { template: "<p><slot /></p>" },
        DialogFooter: { template: "<div><slot /></div>" },
      },
    },
  });

const mockInbox = (cotizando: PedidoHistorialListItemDto[], pendientes: PedidoHistorialListItemDto[]) => {
  getAllOrders.mockImplementation(({ estado }: { estado: string }) => {
    const data = estado === "COTIZANDO" ? cotizando : pendientes;
    return Promise.resolve({
      data,
      meta: { page: 1, limit: 200, total: data.length, total_pages: 1 },
    });
  });
};

describe("SolicitudesView", () => {
  beforeEach(() => {
    getAllOrders.mockReset();
    confirmarPedido.mockReset();
    getContacto.mockReset();
    evaluarDisponibilidad.mockReset();
    replaceMock.mockReset();
    toastError.mockReset();
    toastSuccess.mockReset();
    evaluarDisponibilidad.mockResolvedValue({ disponible: true, motivos: [], sugerencias: [] });
    getContacto.mockResolvedValue({
      facebook_page_url: "https://facebook.com/ania",
      messenger_url_template: "https://m.me/ania?ref={ref}",
    });
  });

  it("carga la bandeja aunque falle configApi.getContacto()", async () => {
    getContacto.mockRejectedValue(new Error("Contacto caído"));
    mockInbox([], [crearPedido({ id: 5, referencia_publica: "AHM-2026-0005" })]);

    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.text()).toContain("AHM-2026-0005");
    expect(wrapper.text()).not.toContain("Contactar por Facebook");
  });

  it("muestra título contextual cuando falla la carga inicial", async () => {
    getAllOrders.mockRejectedValue(new Error("Network error"));

    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.text()).toContain("No pudimos cargar las solicitudes");
    expect(wrapper.text()).not.toContain("No pudimos cargar el historial");
  });

  it("conserva las solicitudes visibles y muestra aviso no destructivo si falla al actualizar", async () => {
    mockInbox([], [crearPedido({ id: 2, referencia_publica: "AHM-2026-0002" })]);
    const wrapper = mountView();
    await flushPromises();

    getAllOrders.mockRejectedValue(new Error("Timeout"));
    const refreshBtn = wrapper
      .findAll("button")
      .find((btn) => btn.text().includes("Actualizar"));
    expect(refreshBtn).toBeDefined();
    await refreshBtn!.trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("AHM-2026-0002");
    expect(wrapper.find('[role="alert"]').text()).toContain(
      "No pudimos actualizar las solicitudes",
    );
  });

  it("muestra modificaciones y productos fijos en un pedido mixto y abre fotos en lightbox inline", async () => {
    const pedidoMixto = crearPedido({
      id: 9,
      estado: "COTIZANDO",
      referencia_publica: "AHM-2026-0009",
      productos: [
        {
          id: 201,
          descripcion_cliente: "Piñata con temática espacial personalizada",
          es_modificacion: true,
          precio_estimado_ia: null,
          precio_fijado_admin: null,
          tiempo_total_estimado_minutos: null,
          foto_referencia_url: null,
          imagenes: [
            { id: 1, url: "/img/ref-1.jpg", alt: null, orden: 1 },
            { id: 2, url: "/img/ref-2.jpg", alt: null, orden: 2 },
          ],
          componentes: [],
        },
        {
          id: 202,
          descripcion_cliente: "Bolsa de dulces estándar x20",
          es_modificacion: false,
          precio_estimado_ia: null,
          precio_fijado_admin: 200,
          tiempo_total_estimado_minutos: 20,
          foto_referencia_url: null,
          imagenes: [],
          componentes: [],
        },
      ],
    });
    mockInbox([pedidoMixto], []);

    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.text()).toContain("Piñata con temática espacial personalizada");
    expect(wrapper.text()).toContain("Bolsa de dulces estándar x20");
    expect(wrapper.findAll("article img").map((img) => img.attributes("alt"))).toEqual([
      "Referencia 1 de la modificación",
      "Referencia 2 de la modificación",
    ]);

    const btnFoto = wrapper
      .findAll("button")
      .find((b) => b.attributes("aria-label") === "Ampliar foto de referencia 1 de AHM-2026-0009");
    expect(btnFoto).toBeDefined();
    await btnFoto!.trigger("click");

    const dialog = wrapper.find('[data-test="dialog"]');
    expect(dialog.exists()).toBe(true);
    expect(dialog.text()).toContain("Foto de referencia");
    expect(dialog.text()).toContain("AHM-2026-0009");
  });

  it("ordena por fecha pedida, filtra por estado y busca por cliente o referencia anunciando en aria-live", async () => {
    const cotizandoLejana = crearPedido({
      id: 11,
      estado: "COTIZANDO",
      referencia_publica: "AHM-LEJANA",
      cliente: { nombre: "Carlos Gómez" },
      fecha_entrega_solicitada: "2026-08-15T00:00:00.000Z",
    });
    const pendienteUrgente = crearPedido({
      id: 12,
      estado: "PENDIENTE_CONFIRMACION",
      referencia_publica: "AHM-URGENTE",
      cliente: { nombre: "María López" },
      fecha_entrega_solicitada: "2026-07-10T00:00:00.000Z",
    });
    mockInbox([cotizandoLejana], [pendienteUrgente]);

    const wrapper = mountView();
    await flushPromises();

    const encabezados = wrapper.findAll("article h2").map((h) => h.text());
    expect(encabezados[0]).toContain("AHM-URGENTE");
    expect(encabezados[1]).toContain("AHM-LEJANA");

    const searchInput = wrapper.find("#solicitudes-busqueda");
    await searchInput.setValue("Carlos");
    expect(wrapper.findAll("article")).toHaveLength(1);
    expect(wrapper.find("article h2").text()).toContain("AHM-LEJANA");
    expect(wrapper.find('[role="status"]').text()).toContain("Mostrando 1 solicitud de 2.");
    expect(replaceMock).toHaveBeenCalledWith({ query: { q: "Carlos" } });

    await searchInput.setValue("");
    const botonPorCotizar = wrapper
      .findAll("button")
      .find((b) => b.text().includes("Por cotizar"));
    await botonPorCotizar!.trigger("click");

    expect(wrapper.findAll("article")).toHaveLength(1);
    expect(wrapper.find("article h2").text()).toContain("AHM-LEJANA");
  });

  it("permite confirmar un pedido fijo in-situ mostrando sus productos y lo retira al completarse", async () => {
    const pendiente = crearPedido({
      id: 21,
      estado: "PENDIENTE_CONFIRMACION",
      referencia_publica: "AHM-2026-0021",
    });
    confirmarPedido.mockResolvedValue({
      ...pendiente,
      estado: "CONFIRMADO",
      fecha_entrega_acordada: "2026-07-20T00:00:00.000Z",
    });
    mockInbox([], [pendiente]);

    const wrapper = mountView();
    await flushPromises();

    const btnAbrir = wrapper
      .findAll("button")
      .find((b) => b.attributes("aria-label") === "Confirmar pedido AHM-2026-0021");
    expect(btnAbrir).toBeDefined();
    await btnAbrir!.trigger("click");

    const dialog = wrapper.find('[data-test="dialog"]');
    expect(dialog.exists()).toBe(true);
    expect(dialog.text()).toContain("Piñata clásica de estrella");

    const btnConfirmarModal = dialog
      .findAll("button")
      .find((b) => b.text().includes("Confirmar pedido"));
    await btnConfirmarModal!.trigger("click");
    await flushPromises();

    expect(confirmarPedido).toHaveBeenCalledWith(21, { fecha_entrega_acordada: "2026-07-20" });
    expect(wrapper.findAll("article")).toHaveLength(0);
    expect(wrapper.text()).toContain("Todo al día");
  });
});
