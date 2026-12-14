import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reactive } from "vue";
import type { PedidoDetalleDto } from "@/types/orders/orderHistoryDto";

const {
  getOrderById,
  getProductById,
  cotizarPedido,
  confirmarPedido,
  getDias,
  evaluar,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  getOrderById: vi.fn(),
  getProductById: vi.fn(),
  cotizarPedido: vi.fn(),
  confirmarPedido: vi.fn(),
  getDias: vi.fn(),
  evaluar: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

const routeState = reactive<{ params: Record<string, string | undefined> }>({
  params: { id: "2", pedidoId: "4" },
});

vi.mock("vue-router", () => ({
  useRoute: () => routeState,
  onBeforeRouteLeave: vi.fn(),
}));

vi.mock("@/services/history/productHistoryApi", () => ({
  ProductHistoryApi: class {
    getOrderById = getOrderById;
  },
}));

vi.mock("@/services/products/productApi", () => ({
  ProductApi: class {
    getProductById = getProductById;
  },
  resolveProductImageUrl: (url: string) => url,
}));

vi.mock("@/services/orders/ordersApi", () => ({
  OrdersApi: class {
    cotizarPedido = cotizarPedido;
    confirmarPedido = confirmarPedido;
  },
}));

vi.mock("@/services/disponibilidad/disponibilidadApi", () => ({
  disponibilidadApi: {
    getDias,
    evaluar,
  },
}));

vi.mock("vue-sonner", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

import OrderDetailView from "@/views/OrderDetailView.vue";

const crearPedido = (over: Partial<PedidoDetalleDto> = {}): PedidoDetalleDto => ({
  id: 4,
  cliente_id: 9,
  nombre: "Caja floral personalizada",
  referencia_publica: "AHM-2026-0004",
  seguimiento_token_publico: "tok-123",
  fecha_solicitud: "2026-06-01T00:00:00.000Z",
  fecha_entrega_solicitada: "2026-06-20T00:00:00.000Z",
  fecha_entrega_acordada: null,
  estado: "COTIZANDO",
  retrasado: false,
  precio_final_total: 850,
  anticipo_pagado: 300,
  notas_admin: null,
  maps_url_omitida: false,
  entrega: {
    id: 1,
    calle: "Av. Reforma",
    numero_casa: "120",
    municipio: "Oaxaca",
    referencia: "Puerta verde",
    maps_url: "https://maps.google.com/?q=17.0,-96.7",
    notas: null,
  },
  cliente_nombre: "María López",
  producto_id: 2,
  categoria: "Adornos de fiesta",
  imagen_referencia_url: null,
  imagen_producto_id: null,
  productos: [
    {
      id: 21,
      descripcion_cliente: "Con listón dorado y tarjeta escrita a mano",
      es_modificacion: true,
      precio_estimado_ia: 780,
      precio_fijado_admin: null,
      tiempo_total_estimado_minutos: 45,
      foto_referencia_url: "/img/ref.jpg",
      imagenes: [{ id: 1, url: "/img/mod-1.jpg", alt: null, orden: 1 }],
      componentes: [
        {
          id: 5,
          nombre: "Listón satinado",
          cantidad: 2,
          unidad_medida: "m",
          costo_unitario_congelado: 35,
        },
      ],
    },
  ],
  ...over,
});

const wrappers: VueWrapper[] = [];

const mountView = () => {
  const w = mount(OrderDetailView, {
    global: {
      stubs: {
        RouterLink: {
          props: ["to"],
          template: '<a class="router-link-stub" href="#"><slot /></a>',
        },
      },
    },
  });
  wrappers.push(w);
  return w;
};

describe("OrderDetailView", () => {
  afterEach(() => {
    while (wrappers.length) {
      wrappers.pop()?.unmount();
    }
  });
  beforeEach(() => {
    routeState.params = { id: "2", pedidoId: "4" };
    getOrderById.mockReset();
    getProductById.mockReset();
    cotizarPedido.mockReset();
    confirmarPedido.mockReset();
    getDias.mockReset();
    evaluar.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();

    getDias.mockResolvedValue({
      desde: "2026-06-01",
      hasta: "2026-06-30",
      min_fecha: "2026-06-10",
      dias_anticipacion_min: 2,
      capacidad_minutos_dia: 240,
      dias: [{ fecha: "2026-06-20", disponible: true, motivos: [] }],
    });
    evaluar.mockResolvedValue({ disponible: true, motivos: [], sugerencias: [] });
  });

  it("muestra enlace contextual, saldo pendiente y permite reintentar cuando falla la carga", async () => {
    getOrderById.mockRejectedValueOnce(new Error("Network error"));
    getProductById.mockResolvedValue({ id: 2, nombre: "Caja floral" });

    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.find('[role="alert"]').text()).toContain("No pudimos cargar el detalle");
    getOrderById.mockResolvedValueOnce(crearPedido());

    await wrapper.find("button").trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("Volver a pedidos de Caja floral");
    expect(wrapper.text()).toContain("Saldo pendiente");
    expect(wrapper.text()).toContain("$550.00");
    expect(wrapper.text()).toContain("Estimación orientativa IA");
    expect(wrapper.html()).not.toContain("bg-white");
    expect(wrapper.html()).not.toContain("bg-blue-600");
  });

  it("recarga el pedido automáticamente cuando cambia route.params.pedidoId", async () => {
    getOrderById.mockResolvedValueOnce(crearPedido({ id: 4, nombre: "Pedido Cuatro" }));
    getProductById.mockResolvedValue({ id: 2, nombre: "Caja floral" });

    const wrapper = mountView();
    await flushPromises();
    expect(wrapper.text()).toContain("Pedido Cuatro");

    getOrderById.mockResolvedValueOnce(crearPedido({ id: 5, nombre: "Pedido Cinco" }));
    routeState.params.pedidoId = "5";
    await flushPromises();

    expect(getOrderById).toHaveBeenCalledWith(5);
    expect(wrapper.text()).toContain("Pedido Cinco");
  });

  it("abre la cotización inline junto a fotos/costos con validación alcanzable, margen y confirmación de descarte", async () => {
    getOrderById.mockResolvedValue(crearPedido());
    getProductById.mockResolvedValue({ id: 2, nombre: "Caja floral" });

    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.html()).not.toContain("text-[11px]");
    expect(wrapper.text()).toContain("Parcial");

    const btnCotizar = wrapper.findAll("button").find((b) => b.text().includes("Cotizar pedido"));
    expect(btnCotizar).toBeDefined();
    await btnCotizar!.trigger("click");
    await flushPromises();

    // Panel inline visible junto a fotos y componentes (no un modal overlay)
    const panel = wrapper.get('aside[aria-label="Panel de cotización del pedido"]');
    expect(panel.text()).toContain("Costo base componentes");
    expect(panel.text()).toContain("$70.00");
    expect(panel.text()).toContain("Margen estimado");
    expect(wrapper.find('img[src="/img/mod-1.jpg"]').exists()).toBe(true);

    // Labels vinculados a inputs por id único
    const labelPrecio = wrapper.get('label[for="cotizar-precio-21"]');
    expect(labelPrecio.text()).toContain("Precio final");

    // Guardar cotización es clickeable y dispara role="alert" alcanzable al fallar validación
    await wrapper.get("form#form-accion-pedido").trigger("submit");
    await flushPromises();
    expect(wrapper.get("#cotizar-precio-error-21").attributes("role")).toBe("alert");

    // Botón rápido para aplicar estimación IA
    const btnUsarIA = wrapper.findAll("button").find((b) => b.text().includes("Usar estimación"));
    await btnUsarIA!.trigger("click");
    expect(panel.text()).toContain("$780.00");
    expect(panel.text()).toContain("$710.00");

    // Cancelar con cambios sin guardar pide confirmación inline antes de descartar
    const btnCancelar = panel.findAll("button").find((b) => b.text().trim() === "Cancelar");
    await btnCancelar!.trigger("click");
    expect(panel.find('[role="alertdialog"]').text()).toContain("Tienes cambios sin guardar");
  });

  it("unifica Confirmar pedido en el panel inline y muestra guía operativa en estados posteriores", async () => {
    getOrderById.mockResolvedValue(crearPedido({ estado: "PENDIENTE_CONFIRMACION" }));
    getProductById.mockResolvedValue({ id: 2, nombre: "Caja floral", requiere_anticipo: true });

    const wrapper = mountView();
    await flushPromises();

    const btnConfirmar = wrapper
      .findAll("button")
      .find((b) => b.text().includes("Confirmar pedido"));
    await btnConfirmar!.trigger("click");
    await flushPromises();

    const panel = wrapper.get('aside[aria-label="Panel de confirmación del pedido"]');
    expect(panel.text()).toContain("Esperando anticipo");
    expect(wrapper.find('img[src="/img/ref.jpg"]').exists()).toBe(true);

    // En estados posteriores (EN_PROCESO) muestra guía operativa y enlaces rápidos
    getOrderById.mockResolvedValue(crearPedido({ id: 6, estado: "EN_PROCESO" }));
    routeState.params.pedidoId = "6";
    await flushPromises();

    expect(wrapper.text()).toContain("en elaboración en el taller");
    expect(wrapper.text()).toContain("Conversaciones");
    expect(wrapper.text()).toContain("Ver agenda");
  });

  it("muestra estado vacío explícito si el pedido no tiene líneas de producto", async () => {
    getOrderById.mockResolvedValue(crearPedido({ productos: [] }));
    getProductById.mockResolvedValue({ id: 2, nombre: "Caja floral" });

    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.text()).toContain("Este pedido no tiene líneas de producto registradas.");
  });

  it("no permite ingresar más de 2 decimales en el precio final de la cotización", async () => {
    getOrderById.mockResolvedValue(
      crearPedido({
        productos: [
          {
            id: 21,
            descripcion_cliente: "Con listón dorado",
            es_modificacion: true,
            precio_estimado_ia: 780.126,
            precio_fijado_admin: null,
            tiempo_total_estimado_minutos: 45,
            foto_referencia_url: null,
            imagenes: [],
            componentes: [],
          },
        ],
      }),
    );
    getProductById.mockResolvedValue({ id: 2, nombre: "Caja floral" });

    const wrapper = mountView();
    await flushPromises();

    const btnCotizar = wrapper.findAll("button").find((b) => b.text().includes("Cotizar pedido"));
    await btnCotizar!.trigger("click");
    await flushPromises();

    const inputPrecio = wrapper.get<HTMLInputElement>("#cotizar-precio-21");
    expect(inputPrecio.attributes("inputmode")).toBe("decimal");

    // Pegar o escribir más de 2 decimales se recorta a 2 decimales
    await inputPrecio.setValue("2342.65743");
    expect(inputPrecio.element.value).toBe("2342.65");

    const panel = wrapper.get('aside[aria-label="Panel de cotización del pedido"]');
    expect(panel.text()).toContain("$2,342.65");

    // Intentar agregar un tercer decimal cuando el modelo ya es "2342.65" mantiene el DOM en "2342.65"
    await inputPrecio.setValue("2342.657");
    expect(inputPrecio.element.value).toBe("2342.65");

    // Caracteres no numéricos y múltiples puntos se limpian manteniendo máximo 2 decimales
    await inputPrecio.setValue("abc12.345.6");
    expect(inputPrecio.element.value).toBe("12.34");

    // Aplicar estimación IA con >2 decimales redondea a 2 decimales
    const btnUsarIA = wrapper.findAll("button").find((b) => b.text().includes("Usar estimación"));
    await btnUsarIA!.trigger("click");
    expect(inputPrecio.element.value).toBe("780.13");
    expect(panel.text()).toContain("$780.13");
  });
});
