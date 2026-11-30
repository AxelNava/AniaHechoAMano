import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { usePedidoCliente } from "@/composables/pedido/usePedidoCliente";
import type { ProductoOpcionesPedidoPublicoDto } from "@/types/products/ProductoOpcionesPedidoPublicoDto";

// ────────────────────────────────────────────────────────────────────────────
// Wizard público de pedido: comportamiento observable de los pasos. Se
// sustituyen las fronteras externas (API de productos, disponibilidad, pedidos,
// sesión OIDC, router y toasts) y se ejercita la UI real de los pasos.
// ────────────────────────────────────────────────────────────────────────────

const {
  getProductOrderOptions,
  getDias,
  evaluar,
  crearPublica,
  crearAutenticada,
  subirImagenes,
  routerPush,
  toast,
  authMock,
} = vi.hoisted(() => ({
  getProductOrderOptions: vi.fn(),
  getDias: vi.fn(),
  evaluar: vi.fn(),
  crearPublica: vi.fn(),
  crearAutenticada: vi.fn(),
  subirImagenes: vi.fn(),
  routerPush: vi.fn(),
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
  authMock: { authenticated: false, profile: null as Record<string, unknown> | null },
}));

vi.mock("@/services/products/productApi", () => ({
  ProductApi: class {
    getProductOrderOptions = getProductOrderOptions;
  },
}));

vi.mock("@/services/disponibilidad/disponibilidadApi", () => ({
  disponibilidadApi: { getDias, evaluar },
  DisponibilidadApi: class {
    getDias = getDias;
    evaluar = evaluar;
  },
}));

vi.mock("@/services/orders/ordersApi", () => ({
  OrdersApi: class {
    createOrderPublico = crearPublica;
    createOrderPublicoAutenticado = crearAutenticada;
    uploadModificacionImagenes = subirImagenes;
  },
}));

vi.mock("@/stores/authStore", () => ({ useAuthStore: () => authMock }));

vi.mock("vue-router", () => ({ useRouter: () => ({ push: routerPush }) }));
vi.mock("vue-sonner", () => ({ toast }));
vi.mock("@/layouts/ProductLayout.vue", () => ({
  default: { name: "ProductLayout", template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/select", () => ({
  Select: { template: "<div><slot /></div>" },
  SelectContent: { template: "<div><slot /></div>" },
  SelectItem: { template: "<div><slot /></div>" },
  SelectTrigger: { template: "<div><slot /></div>" },
  SelectValue: { template: "<div />" },
}));
vi.mock("@/components/ui/calendar", () => ({
  DisponibilidadCalendar: {
    name: "DisponibilidadCalendar",
    props: ["mesVisible", "fechaSeleccionada", "diasDisponibles", "diasDeshabilitados", "minFecha"],
    emits: ["update:mesVisible", "update:fechaSeleccionada"],
    template:
      '<button type="button" data-test="elegir-dia" @click="$emit(\'update:fechaSeleccionada\', \'2026-08-20\')">Elegir día</button>',
  },
}));

import PedidoWizardView from "@/views/PedidoWizardView.vue";

const productoFijo = (): ProductoOpcionesPedidoPublicoDto => ({
  id: 249,
  nombre: "Piñata dinosaurio",
  precio_base: 250,
  permite_modificaciones: false,
  requiere_anticipo: false,
});

const pedidoCreado = () => ({
  id: 12,
  referencia_publica: "AHM-2026-0012",
  seguimiento_token_publico: "8a8f7e6d-test",
  estado: "COTIZANDO",
  productos: [{ id: 31 }],
});

const botonPorTexto = (wrapper: VueWrapper, texto: string) => {
  const boton = wrapper.findAll("button").find((item) => item.text().trim() === texto);
  if (!boton) throw new Error(`No se encontró el botón "${texto}".`);
  return boton;
};

const continuar = async (wrapper: VueWrapper) => {
  await botonPorTexto(wrapper, "Continuar").trigger("click");
  await flushPromises();
};

const llenarDireccion = async (wrapper: VueWrapper) => {
  await wrapper.get("#entrega-calle").setValue("Av. Siempre Viva");
  await wrapper.get("#entrega-numero").setValue("742");
  await wrapper.get("#entrega-maps").setValue("https://maps.google.com/?q=ania");
};

const irAlPasoFecha = async (wrapper: VueWrapper) => {
  await wrapper.get("#contacto-nombre").setValue("Marge Bouvier");
  await wrapper.get("#contacto-telefono").setValue("5512345678");
  await continuar(wrapper);
  await llenarDireccion(wrapper);
  await continuar(wrapper);
};

const irAlPasoConfirmar = async (wrapper: VueWrapper) => {
  await wrapper.get("#contacto-telefono").setValue("5512345678");
  await continuar(wrapper);
  await llenarDireccion(wrapper);
  await continuar(wrapper);
};

const montarWizard = async () => {
  const wrapper = mount(PedidoWizardView);
  await flushPromises();
  return wrapper;
};

describe("PedidoWizardView — el paso Fecha no se bloquea sin tiempo estimado", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    setActivePinia(createPinia());
    getProductOrderOptions.mockReset();
    getDias.mockReset();
    evaluar.mockReset();
    crearPublica.mockReset();
    crearAutenticada.mockReset();
    subirImagenes.mockReset();
    routerPush.mockReset();
    toast.error.mockReset();
    authMock.authenticated = false;
    authMock.profile = null;

    getDias.mockResolvedValue({
      desde: "2026-08-01",
      hasta: "2026-08-31",
      min_fecha: "2026-08-10",
      dias_anticipacion_min: 2,
      capacidad_minutos_dia: 480,
      dias: [{ fecha: "2026-08-20", disponible: true, motivos: [] }],
    });
    evaluar.mockResolvedValue({ disponible: true, motivos: [], sugerencias: [] });
  });

  it("muestra el paso Fecha con un aviso no bloqueante cuando el tiempo total es 0", async () => {
    getProductOrderOptions.mockResolvedValue({ id: 249, tiempo_total_estimado_minutos: 0 });
    usePedidoCliente().agregarLinea(productoFijo());
    const wrapper = await montarWizard();

    await irAlPasoFecha(wrapper);

    expect(wrapper.text()).toContain("¿Para cuándo la quieres?");
    expect(wrapper.text()).toContain("se confirman al cotizar");
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    const continuarFecha = botonPorTexto(wrapper, "Continuar");
    expect((continuarFecha.element as HTMLButtonElement).disabled).toBe(false);
  });

  it("permite elegir fecha y avanzar al resumen cuando el tiempo total es 0", async () => {
    getProductOrderOptions.mockResolvedValue({ id: 249, tiempo_total_estimado_minutos: 0 });
    usePedidoCliente().agregarLinea(productoFijo());
    const wrapper = await montarWizard();

    await irAlPasoFecha(wrapper);
    await wrapper.get('[data-test="elegir-dia"]').trigger("click");
    await continuar(wrapper);

    expect(wrapper.text()).toContain("Resumen del pedido");
  });

  it("mantiene el paso Fecha visible y el reintento cuando la consulta falla", async () => {
    getProductOrderOptions.mockRejectedValueOnce(new Error("500")).mockResolvedValue({
      id: 249,
      tiempo_total_estimado_minutos: 90,
    });
    usePedidoCliente().agregarLinea(productoFijo());
    const wrapper = await montarWizard();

    await irAlPasoFecha(wrapper);

    expect(wrapper.text()).toContain("¿Para cuándo la quieres?");
    const reintentar = botonPorTexto(wrapper, "Reintentar cálculo");

    await reintentar.trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("¿Para cuándo la quieres?");
    expect(wrapper.text()).not.toContain("se confirman al cotizar");
    expect(getProductOrderOptions).toHaveBeenCalledTimes(2);
  });

  it("muestra el texto del error del cálculo en el aviso del paso Fecha", async () => {
    getProductOrderOptions
      .mockRejectedValueOnce(new Error("500"))
      .mockRejectedValueOnce(new Error("500"));
    usePedidoCliente().agregarLinea(productoFijo());
    const wrapper = await montarWizard();

    await irAlPasoFecha(wrapper);
    // El reintento también falla: el aviso distingue el fallo del caso 0/min.
    const reintentar = botonPorTexto(wrapper, "Reintentar cálculo");
    await reintentar.trigger("click");
    await flushPromises();

    const aviso = wrapper.get('[data-testid="pedido-fecha-error-calculo"]');
    expect(aviso.attributes("role")).toBe("alert");
    expect(aviso.text()).toContain("No pudimos obtener un tiempo válido");
  });

  it("con un tiempo conocido no muestra el aviso (comportamiento previo)", async () => {
    getProductOrderOptions.mockResolvedValue({ id: 249, tiempo_total_estimado_minutos: 120 });
    usePedidoCliente().agregarLinea(productoFijo());
    const wrapper = await montarWizard();

    await irAlPasoFecha(wrapper);

    expect(wrapper.text()).toContain("¿Para cuándo la quieres?");
    expect(wrapper.text()).not.toContain("se confirman al cotizar");
  });
});

describe("PedidoWizardView — nombre del cliente según la sesión", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    setActivePinia(createPinia());
    getProductOrderOptions.mockReset();
    getDias.mockReset();
    evaluar.mockReset();
    crearPublica.mockReset();
    crearAutenticada.mockReset();
    subirImagenes.mockReset();
    routerPush.mockReset();
    toast.error.mockReset();
    authMock.authenticated = false;
    authMock.profile = null;
  });

  it("con sesión muestra el nombre de la identidad de solo lectura y lo envía", async () => {
    authMock.authenticated = true;
    authMock.profile = { sub: "comprador-1", name: "Ana Compradora" };
    crearAutenticada.mockResolvedValue(pedidoCreado());
    usePedidoCliente().agregarLinea(productoFijo(), {
      esModificacion: true,
      descripcion: "En tonos verdes",
    });
    const wrapper = await montarWizard();

    expect(wrapper.text()).toContain("Ana Compradora");
    expect(wrapper.find("#contacto-nombre").exists()).toBe(false);

    await irAlPasoConfirmar(wrapper);
    await botonPorTexto(wrapper, "Enviar solicitud").trigger("click");
    await flushPromises();

    expect(crearAutenticada).toHaveBeenCalledTimes(1);
    expect(crearPublica).not.toHaveBeenCalled();
    const payload = crearAutenticada.mock.calls[0][0] as {
      cliente_nuevo?: { nombre?: string };
    };
    expect(payload.cliente_nuevo?.nombre).toBe("Ana Compradora");
  });

  it("sin sesión conserva el nombre editable y lo envía tal cual (comportamiento previo)", async () => {
    crearPublica.mockResolvedValue(pedidoCreado());
    usePedidoCliente().agregarLinea(productoFijo(), {
      esModificacion: true,
      descripcion: "En tonos verdes",
    });
    const wrapper = await montarWizard();

    const campoNombre = wrapper.find("#contacto-nombre");
    expect(campoNombre.exists()).toBe(true);
    await campoNombre.setValue("Marge Bouvier");

    await irAlPasoConfirmar(wrapper);
    await botonPorTexto(wrapper, "Enviar solicitud").trigger("click");
    await flushPromises();

    expect(crearPublica).toHaveBeenCalledTimes(1);
    expect(crearAutenticada).not.toHaveBeenCalled();
    const payload = crearPublica.mock.calls[0][0] as {
      cliente_nuevo?: { nombre?: string };
    };
    expect(payload.cliente_nuevo?.nombre).toBe("Marge Bouvier");
  });
});
