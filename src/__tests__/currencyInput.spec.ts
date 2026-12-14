import { describe, expect, it, vi, beforeEach } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { ref } from "vue";
import {
  esMontoValidoDosDecimales,
  normalizarMontoAlSalir,
  parsearMontoDosDecimales,
  redondearMontoDosDecimales,
  sanitizarMontoDosDecimales,
} from "@/utils/currencyInput";

const {
  getProductById,
  getProductOrderInfo,
  getCategories,
  fetchCategories,
  fetchComponents,
  createOrder,
  searchClientes,
  router,
} = vi.hoisted(() => ({
  getProductById: vi.fn(),
  getProductOrderInfo: vi.fn(),
  getCategories: vi.fn(),
  fetchCategories: vi.fn(),
  fetchComponents: vi.fn(),
  createOrder: vi.fn(),
  searchClientes: vi.fn(),
  router: { back: vi.fn(), push: vi.fn() },
}));

const categories = ref([{ id: 1, nombre: "Piñatas" }]);
const components = ref([]);

vi.mock("vue-router", () => ({
  useRouter: () => router,
  useRoute: () => ({ params: { id: "7" } }),
  onBeforeRouteLeave: vi.fn(),
}));

vi.mock("vue-sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("pinia", () => ({
  storeToRefs: (store: Record<string, unknown>) => store,
}));

vi.mock("@/stores/categoriesStore", () => ({
  useCategoriesStore: () => ({ categories, fetchCategories }),
}));

vi.mock("@/stores/componentsStore", () => ({
  useComponentsStore: () => ({ components, fetchComponents }),
}));

vi.mock("@/services/categories/categoriesApi", () => ({
  CategoriesApi: class {
    getCategories = getCategories;
    createCategories = vi.fn();
  },
}));

vi.mock("@/services/products/componentsApi", () => ({
  ComponentsApi: class {
    createComponentes = vi.fn();
  },
}));

vi.mock("@/services/clientes/clientesApi", () => ({
  ClientesApi: class {
    searchClientes = searchClientes;
  },
}));

vi.mock("@/services/orders/ordersApi", () => ({
  OrdersApi: class {
    createOrder = createOrder;
  },
}));

vi.mock("@/services/products/productApi", () => ({
  ProductApi: class {
    createProductWithImages = vi.fn();
    updateProductWithImages = vi.fn();
    getProductById = getProductById;
    getProductOrderInfo = getProductOrderInfo;
    getProductsPaginated = vi.fn().mockResolvedValue({ data: [] });
  },
  getProductImageBinaryUrl: (productId: number, imageId: number) =>
    `/api/productos/${productId}/imagenes/${imageId}/binario`,
  resolveProductBinaryUrl: (url: string) => `/api${url}`,
  resolveProductImageUrl: (url: string) => url,
}));

import ProductCreateView from "@/views/ProductCreateView.vue";
import ProductEditView from "@/views/ProductEditView.vue";
import OrderCreateView from "@/views/OrderCreateView.vue";
import CatalogadorBorradorPanel from "@/components/catalogador/CatalogadorBorradorPanel.vue";

const stubs = {
  ProductImagesManager: { template: "<div />" },
  ProductComponentsManager: { template: "<div />" },
  RouterLink: { template: "<a><slot /></a>" },
};

describe("currencyInput utils", () => {
  it("sanitiza texto monetario a dígitos y máximo 2 decimales", () => {
    expect(sanitizarMontoDosDecimales("2342.65743")).toBe("2342.65");
    expect(sanitizarMontoDosDecimales("$ 1,234.567")).toBe("1234.56");
    expect(sanitizarMontoDosDecimales("abc12.3.45")).toBe("12.34");
    expect(sanitizarMontoDosDecimales("-50.129")).toBe("50.12");
    expect(sanitizarMontoDosDecimales("120.")).toBe("120.");
    expect(sanitizarMontoDosDecimales(".5")).toBe(".5");
  });

  it("normaliza bordes al salir del campo", () => {
    expect(normalizarMontoAlSalir(".5")).toBe("0.5");
    expect(normalizarMontoAlSalir("120.")).toBe("120");
    expect(normalizarMontoAlSalir(".")).toBe("");
    expect(normalizarMontoAlSalir("")).toBe("");
    expect(normalizarMontoAlSalir("2342.657")).toBe("2342.65");
  });

  it("valida montos con máximo 2 decimales", () => {
    expect(esMontoValidoDosDecimales("0")).toBe(true);
    expect(esMontoValidoDosDecimales("2342.65")).toBe(true);
    expect(esMontoValidoDosDecimales(2342.65)).toBe(true);
    expect(esMontoValidoDosDecimales("2342.657")).toBe(false);
    expect(esMontoValidoDosDecimales(2342.65743)).toBe(false);
    expect(esMontoValidoDosDecimales("-10")).toBe(false);
    expect(esMontoValidoDosDecimales("")).toBe(false);
  });

  it("parsea y redondea correctamente", () => {
    expect(parsearMontoDosDecimales("2342.657")).toBe(2342.65);
    expect(parsearMontoDosDecimales("")).toBeNull();
    expect(parsearMontoDosDecimales(".")).toBeNull();
    expect(redondearMontoDosDecimales(780.126)).toBe(780.13);
  });
});

describe("Inputs monetarios limitados a 2 decimales en vistas y paneles", () => {
  beforeEach(() => {
    getProductById.mockReset();
    getProductOrderInfo.mockReset();
    getCategories.mockResolvedValue(categories.value);
    fetchCategories.mockResolvedValue(undefined);
    fetchComponents.mockResolvedValue(undefined);
  });

  it("ProductCreateView limita el precio a 2 decimales", async () => {
    const wrapper = mount(ProductCreateView, { global: { stubs } });
    await flushPromises();

    const inputPrecio = wrapper.get<HTMLInputElement>('input[inputmode="decimal"]');
    await inputPrecio.setValue("2342.65743");
    expect(inputPrecio.element.value).toBe("2342.65");

    await inputPrecio.setValue("2342.657");
    expect(inputPrecio.element.value).toBe("2342.65");
  });

  it("ProductEditView limita el precio base a 2 decimales", async () => {
    getProductById.mockResolvedValue({
      id: 7,
      nombre: "Piñata Luna",
      descripcion: "Desc",
      precio_base: 450,
      categoria_id: 1,
      activo: true,
      permite_modificaciones: false,
      requiere_anticipo: false,
      componentes: [],
      imagenes: [],
    });

    const wrapper = mount(ProductEditView, { global: { stubs } });
    await flushPromises();

    const inputPrecio = wrapper.get<HTMLInputElement>("#product-price");
    expect(inputPrecio.attributes("inputmode")).toBe("decimal");

    await inputPrecio.setValue("2342.65743");
    expect(inputPrecio.element.value).toBe("2342.65");

    await inputPrecio.setValue("2342.657");
    expect(inputPrecio.element.value).toBe("2342.65");
  });

  it("OrderCreateView limita anticipo, precio final total y precio fijado por línea a 2 decimales", async () => {
    getProductOrderInfo.mockResolvedValue({
      id: 7,
      nombre: "Piñata Luna",
      categoria_id: 1,
      precio_base: 450,
      tiempo_total_estimado_minutos: 60,
      componentes: [],
    });

    const wrapper = mount(OrderCreateView, { global: { stubs } });
    await flushPromises();

    const inputsMonetarios = wrapper.findAll<HTMLInputElement>('input[inputmode="decimal"]');
    expect(inputsMonetarios).toHaveLength(3);

    for (const input of inputsMonetarios) {
      await input.setValue("2342.65743");
      expect(input.element.value).toBe("2342.65");

      await input.setValue("2342.657");
      expect(input.element.value).toBe("2342.65");
    }
  });

  it("CatalogadorBorradorPanel limita precio base y costo unitario a 2 decimales", async () => {
    const wrapper = mount(CatalogadorBorradorPanel, {
      props: {
        borrador: {
          producto: {
            nombre: "Piñata",
            descripcion: "Desc",
            categoria_id_sugerida: 1,
            precio_base_sugerido: 300,
            margen_ganancia_porcentaje_sugerido: 30,
            permite_modificaciones: true,
            requiere_anticipo: true,
          },
          componentes: [
            {
              _uid: "c1",
              componente_existente_id: null,
              nombre: "Cartón",
              tipo: "MATERIAL",
              unidad_medida: "pliego",
              cantidad: 2,
              costo_unitario_estimado: 15,
              minutos_estimados: 10,
              tipo_tiempo: "ELABORACION_MANUAL",
              requiere_pedido_previo: false,
            },
          ],
          resumen_costeo: {
            costo_total_estimado: 30,
            minutos_totales_estimados: 20,
            margen_aplicado_porcentaje: 30,
            precio_sugerido: 39,
            advertencias: [],
          },
        },
        resumenCosteo: null,
        categorias: [{ id: 1, nombre: "Piñatas" }],
        enviando: false,
        confirmando: false,
        errorConfirmacion: "",
        erroresCampos: {},
        ultimoResultado: null,
        advertenciaPortadaPostConfirmacion: "",
        imagenPortadaPreview: "",
        tieneImagenPortada: false,
        puedeDeshacerRefinamiento: false,
      },
      global: { stubs },
    });

    const inputPrecio = wrapper.get<HTMLInputElement>("#borrador-precio");
    expect(inputPrecio.attributes("inputmode")).toBe("decimal");
    await inputPrecio.setValue("2342.65743");
    expect(inputPrecio.element.value).toBe("2342.65");
    await inputPrecio.setValue("2342.657");
    expect(inputPrecio.element.value).toBe("2342.65");

    const inputCosto = wrapper.get<HTMLInputElement>("#comp-costo-c1");
    expect(inputCosto.attributes("inputmode")).toBe("decimal");
    await inputCosto.setValue("89.9999");
    expect(inputCosto.element.value).toBe("89.99");
    await inputCosto.setValue("89.998");
    expect(inputCosto.element.value).toBe("89.99");
  });
});
