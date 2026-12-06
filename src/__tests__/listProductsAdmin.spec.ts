import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createMemoryHistory, createRouter } from "vue-router";
import ListProducts from "@/components/dashboard/list-products.vue";
import { CategoriesApi } from "@/services/categories/categoriesApi";
import { ProductApi } from "@/services/products/productApi";
import type { ProductDto } from "@/types/products/ProductDto";

const makeProduct = (overrides: Partial<ProductDto> = {}): ProductDto => ({
  id: 1,
  nombre: "Caja floral artesanal",
  descripcion: "Caja pintada a mano con detalles florales",
  precio_base: 450,
  categoria_id: 2,
  activo: true,
  permite_modificaciones: true,
  requiere_anticipo: false,
  componentes: [],
  imagenes: [],
  ...overrides,
});

const createTestRouter = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/admin/products", component: { template: "<div />" } },
      { path: "/admin/products/new", component: { template: "<div />" } },
      { path: "/admin/products/import", component: { template: "<div />" } },
      { path: "/admin/products/edit/:id", component: { template: "<div />" } },
      { path: "/admin/products/:id/orders", component: { template: "<div />" } },
      { path: "/admin/products/:id/orders/new", component: { template: "<div />" } },
    ],
  });

describe("ListProducts admin view", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(CategoriesApi.prototype, "getCategories").mockResolvedValue([
      { id: 2, nombre: "Papelería creativa" },
    ]);
  });

  it("renders h1, category/modificable badges, formatted price, accessible links, and pagination", async () => {
    const getPaginatedSpy = vi
      .spyOn(ProductApi.prototype, "getProductsPaginated")
      .mockResolvedValue({
        data: [makeProduct()],
        meta: { page: 1, limit: 20, total: 48, total_pages: 3 },
      });

    const router = createTestRouter();
    await router.push("/admin/products");
    await router.isReady();

    const wrapper = mount(ListProducts, {
      global: { plugins: [router] },
    });
    await flushPromises();

    expect(wrapper.find("h1").text()).toBe("Productos");
    expect(wrapper.text()).toContain("Mostrando 1–20 de 48 productos");
    expect(wrapper.text()).toContain("Papelería creativa");
    expect(wrapper.text()).toContain("Modificable");
    expect(wrapper.text()).toContain("$450.00");

    const editLinks = wrapper.findAll('a[aria-label="Editar Caja floral artesanal"]');
    expect(editLinks.length).toBeGreaterThanOrEqual(2);
    expect(editLinks[0]?.attributes("href")).toBe("/admin/products/edit/1");

    const table = wrapper.find('table[aria-label="Catálogo de productos"]');
    expect(table.exists()).toBe(true);
    expect(table.findAll('th[scope="col"]').length).toBe(4);
    expect(
      table.find('button[aria-label="Ordenar por Precio base de menor a mayor"]').exists(),
    ).toBe(true);
    expect(
      table.find('button[aria-label="Ordenar por Producto de A a Z"]').exists(),
    ).toBe(true);

    const nextButton = wrapper.findAll("button").find((b) => b.text().includes("Siguiente"));
    expect(nextButton?.exists()).toBe(true);
    await nextButton!.trigger("click");
    await flushPromises();

    expect(getPaginatedSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2, limit: 20 }),
    );
    expect(router.currentRoute.value.query.page).toBe("2");
  });

  it("shows search chip only after submitting and exposes aria-busy during reload", async () => {
    let resolveSearch!: (value: {
      data: ProductDto[];
      meta: { page: number; limit: number; total: number; total_pages: number };
    }) => void;
    const pendingSearch = new Promise<{
      data: ProductDto[];
      meta: { page: number; limit: number; total: number; total_pages: number };
    }>((resolve) => {
      resolveSearch = resolve;
    });

    vi.spyOn(ProductApi.prototype, "getProductsPaginated")
      .mockResolvedValueOnce({
        data: [makeProduct()],
        meta: { page: 1, limit: 20, total: 1, total_pages: 1 },
      })
      .mockReturnValueOnce(pendingSearch);

    const router = createTestRouter();
    await router.push("/admin/products");
    await router.isReady();

    const wrapper = mount(ListProducts, {
      global: { plugins: [router] },
    });
    await flushPromises();

    const input = wrapper.find("#productSearch");
    await input.setValue("floral");
    expect(wrapper.text()).not.toContain('Búsqueda: "floral"');

    await input.trigger("keyup.enter");
    expect(wrapper.text()).toContain('Búsqueda: "floral"');
    expect(wrapper.find('section[aria-busy="true"]').exists()).toBe(true);

    resolveSearch({
      data: [makeProduct()],
      meta: { page: 1, limit: 20, total: 1, total_pages: 1 },
    });
    await flushPromises();

    expect(wrapper.find('section[aria-busy="false"]').exists()).toBe(true);
  });

  it("shows an explicit alert banner with retry when the API fails instead of masking as empty", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const getPaginatedSpy = vi
      .spyOn(ProductApi.prototype, "getProductsPaginated")
      .mockRejectedValueOnce(new Error("Network down"))
      .mockResolvedValueOnce({
        data: [makeProduct()],
        meta: { page: 1, limit: 20, total: 1, total_pages: 1 },
      });

    const router = createTestRouter();
    await router.push("/admin/products");
    await router.isReady();

    const wrapper = mount(ListProducts, {
      global: { plugins: [router] },
    });
    await flushPromises();

    const alert = wrapper.find('[role="alert"]');
    expect(alert.exists()).toBe(true);
    expect(alert.text()).toContain("No pudimos cargar los productos");
    expect(wrapper.findAll("button").filter((b) => b.text().trim() === "Reintentar").length).toBe(1);

    const retryButton = alert.find("button");
    await retryButton.trigger("click");
    await flushPromises();

    expect(getPaginatedSpy).toHaveBeenCalledTimes(2);
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(wrapper.text()).toContain("Caja floral artesanal");
  });

  it("shows filtered empty state with clear-filters CTA and resets filters when clicked", async () => {
    const getPaginatedSpy = vi
      .spyOn(ProductApi.prototype, "getProductsPaginated")
      .mockResolvedValueOnce({
        data: [makeProduct()],
        meta: { page: 1, limit: 20, total: 1, total_pages: 1 },
      })
      .mockResolvedValueOnce({
        data: [],
        meta: { page: 1, limit: 20, total: 0, total_pages: 1 },
      })
      .mockResolvedValueOnce({
        data: [makeProduct()],
        meta: { page: 1, limit: 20, total: 1, total_pages: 1 },
      });

    const router = createTestRouter();
    await router.push("/admin/products");
    await router.isReady();

    const wrapper = mount(ListProducts, {
      global: { plugins: [router] },
    });
    await flushPromises();

    const input = wrapper.find("#productSearch");
    await input.setValue("inexistente");
    await input.trigger("keyup.enter");
    await flushPromises();

    expect(wrapper.text()).toContain("No se encontraron productos");
    const clearBtn = wrapper.findAll("button").find((b) => b.text().includes("Limpiar filtros"));
    expect(clearBtn?.exists()).toBe(true);

    await clearBtn!.trigger("click");
    await flushPromises();

    expect(getPaginatedSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, limit: 20, search: undefined }),
    );
    expect(wrapper.text()).toContain("Caja floral artesanal");
  });

  it("hydrates filters, sort, and page from route.query and refetches when requested page exceeds total_pages", async () => {
    const getPaginatedSpy = vi
      .spyOn(ProductApi.prototype, "getProductsPaginated")
      .mockResolvedValueOnce({
        data: [],
        meta: { page: 5, limit: 20, total: 25, total_pages: 2 },
      })
      .mockResolvedValueOnce({
        data: [makeProduct()],
        meta: { page: 2, limit: 20, total: 25, total_pages: 2 },
      });

    const router = createTestRouter();
    await router.push("/admin/products?search=floral&categoria_id=2&activo=true&sort=nombre:asc&page=5");
    await router.isReady();

    const wrapper = mount(ListProducts, {
      global: { plugins: [router] },
    });
    await flushPromises();

    expect(getPaginatedSpy).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        page: 5,
        limit: 20,
        search: "floral",
        categoria_id: 2,
        activo: true,
        sort: "nombre:asc",
      }),
    );
    expect(getPaginatedSpy).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        page: 2,
        limit: 20,
        search: "floral",
        categoria_id: 2,
        activo: true,
        sort: "nombre:asc",
      }),
    );
    expect(router.currentRoute.value.query.page).toBe("2");
    expect(wrapper.text()).toContain('Búsqueda: "floral"');
    expect(wrapper.text()).toContain("Caja floral artesanal");
  });

  it("shows a non-blocking notice when categories fail to load and syncs typed search text on select change", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(CategoriesApi.prototype, "getCategories").mockRejectedValueOnce(
      new Error("Categories unavailable"),
    );
    const getPaginatedSpy = vi
      .spyOn(ProductApi.prototype, "getProductsPaginated")
      .mockResolvedValue({
        data: [makeProduct()],
        meta: { page: 1, limit: 20, total: 1, total_pages: 1 },
      });

    const router = createTestRouter();
    await router.push("/admin/products");
    await router.isReady();

    const wrapper = mount(ListProducts, {
      global: { plugins: [router] },
    });
    await flushPromises();

    expect(wrapper.text()).toContain("No se pudieron cargar las categorías");

    await wrapper.find("#productSearch").setValue("borrador");
    await wrapper.find("#activeFilter").setValue("true");
    await flushPromises();

    expect(getPaginatedSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: "borrador", activo: true }),
    );
    expect(wrapper.text()).toContain('Búsqueda: "borrador"');
  });
});
