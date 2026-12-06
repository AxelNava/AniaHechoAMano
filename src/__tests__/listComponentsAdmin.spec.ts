import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import ListComponents from "@/components/dashboard/list-components.vue";
import { ComponentsApi } from "@/services/products/componentsApi";
import type { ComponenteDto } from "@/types/products/ComponenteDto";

const makeComponent = (overrides: Partial<ComponenteDto> = {}): ComponenteDto => ({
  id: 1,
  tipo: "MATERIAL",
  nombre: "Papel opalina 250g",
  descripcion: "Pliego blanco mate para cajas y etiquetas",
  unidad_medida: "pliego",
  requiere_pedido_previo: false,
  activo: true,
  ...overrides,
});

const createTestRouter = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/admin/components", component: { template: "<div />" } },
      { path: "/admin/components/new", component: { template: "<div />" } },
      { path: "/admin/components/edit/:id", component: { template: "<div />" } },
    ],
  });

const mountListComponents = async (initialPath = "/admin/components") => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const router = createTestRouter();
  await router.push(initialPath);
  await router.isReady();

  const wrapper = mount(ListComponents, {
    global: { plugins: [pinia, router] },
  });
  return { wrapper, router };
};

describe("ListComponents admin view", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders h1, formatted tipo labels, lead-time badge, accessible links, and mobile cards", async () => {
    vi.spyOn(ComponentsApi.prototype, "getComponentes").mockResolvedValue([
      makeComponent({
        id: 1,
        tipo: "MATERIAL",
        nombre: "Listón satinado",
        unidad_medida: "metro",
        requiere_pedido_previo: true,
        activo: true,
      }),
      makeComponent({
        id: 2,
        tipo: "ELEMENTO_ELABORADO",
        nombre: "Moño artesanal",
        unidad_medida: "pieza",
        requiere_pedido_previo: false,
        activo: false,
      }),
    ]);

    const { wrapper } = await mountListComponents();
    await flushPromises();

    expect(wrapper.find("h1").text()).toBe("Componentes");
    expect(wrapper.text()).toContain("2 componentes");
    expect(wrapper.text()).toContain("Material");
    expect(wrapper.text()).toContain("Elemento elaborado");
    expect(wrapper.text()).not.toContain("ELEMENTO_ELABORADO");
    expect(wrapper.text()).toContain("Pedido previo");
    expect(wrapper.text()).toContain("Inactivo");

    const createLink = wrapper.find('a[href="/admin/components/new"]');
    expect(createLink.exists()).toBe(true);

    // Desktop table + mobile card list each render an accessible edit link
    const editLinks = wrapper.findAll('a[aria-label="Editar Listón satinado"]');
    expect(editLinks.length).toBe(2);
    expect(editLinks[0]?.attributes("href")).toBe("/admin/components/edit/1");

    const table = wrapper.find('table[aria-label="Catálogo de componentes"]');
    expect(table.exists()).toBe(true);
    expect(table.findAll('th[scope="col"]').length).toBe(5);
    expect(
      table.find('button[aria-label="Ordenar por Componente de A a Z"]').exists(),
    ).toBe(true);

    const mobileList = wrapper.find('ul[aria-label="Listado de componentes"]');
    expect(mobileList.exists()).toBe(true);
    expect(mobileList.findAll("li").length).toBe(2);
  });

  it("shows loading skeleton during initial fetch and error banner with retry on failure", async () => {
    let rejectFetch!: (reason?: unknown) => void;
    const pendingFetch = new Promise<ComponenteDto[]>((_, reject) => {
      rejectFetch = reject;
    });

    const apiSpy = vi
      .spyOn(ComponentsApi.prototype, "getComponentes")
      .mockReturnValueOnce(pendingFetch)
      .mockResolvedValueOnce([makeComponent({ id: 7, nombre: "Caja rígida" })]);

    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const { wrapper } = await mountListComponents();
    expect(wrapper.find('[role="status"][aria-label="Cargando componentes"]').exists()).toBe(true);

    rejectFetch(new Error("Network error"));
    await flushPromises();

    const alert = wrapper.find('[role="alert"]');
    expect(alert.exists()).toBe(true);
    expect(alert.text()).toContain("No pudimos cargar el catálogo de componentes");
    expect(wrapper.text()).not.toContain("Aún no hay componentes registrados");

    const retryButton = alert.find("button");
    await retryButton.trigger("click");
    await flushPromises();

    expect(apiSpy).toHaveBeenCalledTimes(2);
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(wrapper.text()).toContain("Caja rígida");

    consoleErrorSpy.mockRestore();
  });

  it("filters by search (including unidad_medida and trimmed whitespace), tipo, estado, and pedido previo", async () => {
    vi.spyOn(ComponentsApi.prototype, "getComponentes").mockResolvedValue([
      makeComponent({
        id: 1,
        tipo: "MATERIAL",
        nombre: "Cartulina perlada",
        unidad_medida: "pliego",
        requiere_pedido_previo: true,
        activo: true,
      }),
      makeComponent({
        id: 2,
        tipo: "ELEMENTO_ELABORADO",
        nombre: "Figura de fondant",
        unidad_medida: "pieza",
        requiere_pedido_previo: false,
        activo: false,
      }),
    ]);

    const { wrapper, router } = await mountListComponents();
    await flushPromises();

    const searchInput = wrapper.find("#componentSearch");
    await searchInput.setValue("   ");
    await flushPromises();
    expect(wrapper.text()).toContain("2 componentes");

    await searchInput.setValue("pieza");
    await flushPromises();
    expect(wrapper.text()).toContain("1 componente");
    expect(wrapper.text()).toContain("Figura de fondant");
    expect(router.currentRoute.value.query.search).toBe("pieza");

    const clearSearchButton = wrapper.find('button[aria-label="Limpiar búsqueda"]');
    expect(clearSearchButton.exists()).toBe(true);
    await clearSearchButton.trigger("click");
    await flushPromises();
    expect(wrapper.text()).toContain("2 componentes");

    await wrapper.find("#componentLeadTimeFilter").setValue("true");
    await flushPromises();
    expect(wrapper.text()).toContain("1 componente");
    expect(wrapper.text()).toContain("Cartulina perlada");
    expect(router.currentRoute.value.query.pedido_previo).toBe("true");

    await wrapper.find("#componentActivoFilter").setValue("false");
    await flushPromises();
    expect(wrapper.text()).toContain("0 resultados");
    expect(wrapper.text()).toContain("No se encontraron componentes con los filtros actuales.");
    expect(wrapper.text()).not.toContain("Aún no hay componentes registrados.");

    const resetButton = wrapper
      .findAll("button")
      .find((btn) => btn.text().trim() === "Limpiar todo");
    expect(resetButton?.exists()).toBe(true);
    await resetButton!.trigger("click");
    await flushPromises();
    expect(wrapper.text()).toContain("2 componentes");
  });

  it("shows empty-catalog CTA when backend returns an empty list", async () => {
    vi.spyOn(ComponentsApi.prototype, "getComponentes").mockResolvedValue([]);

    const { wrapper } = await mountListComponents();
    await flushPromises();

    expect(wrapper.text()).toContain("Sin componentes registrados");
    expect(wrapper.text()).toContain("Aún no hay componentes registrados.");
    expect(wrapper.findAll('a[href="/admin/components/new"]').length).toBeGreaterThanOrEqual(2);
  });

  it("sorts columns and paginates lists exceeding 20 items with URL sync", async () => {
    const items = Array.from({ length: 25 }, (_, index) =>
      makeComponent({
        id: index + 1,
        nombre: `Componente ${String(index + 1).padStart(2, "0")}`,
      }),
    );
    vi.spyOn(ComponentsApi.prototype, "getComponentes").mockResolvedValue(items);

    const { wrapper, router } = await mountListComponents();
    await flushPromises();

    expect(wrapper.text()).toContain("Mostrando 1–20 de 25 componentes");

    const nextButton = wrapper.findAll("button").find((b) => b.text().includes("Siguiente"));
    expect(nextButton?.exists()).toBe(true);
    await nextButton!.trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("Mostrando 21–25 de 25 componentes");
    expect(router.currentRoute.value.query.page).toBe("2");

    const sortByNameButton = wrapper.find('button[aria-label="Ordenar por Componente de A a Z"]');
    await sortByNameButton.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.sort).toBe("nombre:asc");
    expect(router.currentRoute.value.query.page).toBeUndefined();
  });
});
