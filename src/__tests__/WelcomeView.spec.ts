import { describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createMemoryHistory, createRouter } from "vue-router";
import { createPinia, setActivePinia } from "pinia";
import WelcomeView from "@/views/WelcomeView.vue";
import AppFooter from "@/components/AppFooter.vue";
import SecondaryButton from "@/components/base/SecondaryButton.vue";
import ProductCard from "@/components/ProductCard.vue";
import { catalogConfig } from "@/config/catalog";
import { catalogApi } from "@/services/products/catalogApi";

vi.mock("@/services/products/catalogApi", () => ({
  catalogApi: {
    getCatalogProducts: vi.fn(),
  },
}));

const createTestRouter = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "welcome", component: { template: "<div />" } },
      { path: "/pedido", name: "pedido-wizard", component: { template: "<div />" } },
      { path: "/about", name: "about", component: { template: "<div />" } },
      {
        path: "/categoria/:slug",
        name: "category-catalog",
        component: { template: "<div />" },
      },
      {
        path: "/categoria/:slug/producto/:id",
        name: "producto-detalle",
        component: { template: "<div />" },
      },
    ],
  });

describe("AppFooter — P0 real links & claims", () => {
  it("renders all catalogConfig categories and real routes with zero empty hrefs or unconfirmed claims", async () => {
    const router = createTestRouter();
    await router.push("/");
    await router.isReady();

    const wrapper = mount(AppFooter, {
      global: { plugins: [router] },
    });

    const links = wrapper.findAll("a");
    expect(links.length).toBeGreaterThanOrEqual(Object.keys(catalogConfig).length + 2);

    for (const link of links) {
      expect(link.attributes("href")).toBeTruthy();
    }

    for (const category of Object.values(catalogConfig)) {
      expect(wrapper.text()).toContain(category.titulo);
      expect(wrapper.find(`a[href="/categoria/${category.slug}"]`).exists()).toBe(true);
    }

    expect(wrapper.find('a[href="/pedido"]').exists()).toBe(true);
    expect(wrapper.find('a[href="/about"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain("Desayunos");
    expect(wrapper.text()).not.toContain("Ramos florales");
    expect(wrapper.text()).not.toContain("Guerrero, México");
  });
});

describe("SecondaryButton & ProductCard — P0 semantic tokens & navigation", () => {
  it("SecondaryButton renders RouterLink for internal routes and anchor for hash links", async () => {
    const router = createTestRouter();
    await router.push("/");
    await router.isReady();

    const internal = mount(SecondaryButton, {
      props: { url: "/pedido", selected: true },
      slots: { default: "Solicitar cotización" },
      global: { plugins: [router] },
    });
    expect(internal.find('a[href="/pedido"]').exists()).toBe(true);
    expect(internal.classes()).toContain("bg-brand-cta");
    expect(internal.classes()).not.toContain("text-[1.1rem]");

    const hash = mount(SecondaryButton, {
      props: { url: "#productos" },
      slots: { default: "Ver productos" },
      global: { plugins: [router] },
    });
    expect(hash.find('a[href="#productos"]').exists()).toBe(true);
    expect(hash.classes()).toContain("bg-card");
  });

  it("ProductCard binds ariaLabel to RouterLink and uses dark-safe card tokens without hover blur", async () => {
    const router = createTestRouter();
    await router.push("/");
    await router.isReady();

    const wrapper = mount(ProductCard, {
      props: {
        title: "Caja sorpresa floral",
        tags: { CATEGORIA: "Papelería creativa" },
        urlTarget: "/categoria/papeleria-creativa/producto/1",
        ariaLabel: "Ver detalles de Caja sorpresa floral",
      },
      slots: { default: "Hecha a mano." },
      global: { plugins: [router] },
    });

    const link = wrapper.find('a[href="/categoria/papeleria-creativa/producto/1"]');
    expect(link.exists()).toBe(true);
    expect(link.attributes("aria-label")).toBe("Ver detalles de Caja sorpresa floral");
    expect(wrapper.classes()).toContain("bg-card");
    expect(wrapper.html()).not.toContain("blur-[1px]");
  });
});

describe("WelcomeView — P0 dark-safe surfaces, /pedido CTA & error retry", () => {
  it("renders hero CTA to /pedido and allows retrying when product load fails", async () => {
    setActivePinia(createPinia());
    const router = createTestRouter();
    await router.push("/");
    await router.isReady();

    const getCatalogMock = vi.mocked(catalogApi.getCatalogProducts);
    getCatalogMock.mockRejectedValueOnce(new Error("Network error"));
    getCatalogMock.mockResolvedValueOnce({
      data: [],
      meta: { total: 0, page: 1, limit: 6, total_pages: 0 },
    });

    const wrapper = mount(WelcomeView, {
      global: {
        plugins: [router],
        stubs: { AppHeader: true, PrimaryLogo: true },
      },
    });

    await flushPromises();

    expect(wrapper.find('a[href="/pedido"]').exists()).toBe(true);
    expect(wrapper.find("section.bg-brand-surface").exists()).toBe(true);
    expect(wrapper.find('nav[aria-label="Líneas artesanales"]').exists()).toBe(true);
    expect(wrapper.find('nav[aria-label="Líneas artesanales"]').classes()).toContain("lg:hidden");
    for (const category of Object.values(catalogConfig)) {
      expect(
        wrapper.find(`nav[aria-label="Líneas artesanales"] a[href="/categoria/${category.slug}"]`).exists(),
      ).toBe(true);
    }
    expect(wrapper.text()).toContain("Cómo funciona tu encargo");
    expect(wrapper.text()).toContain("Cotización a medida");
    expect(wrapper.text()).toContain("No pudimos cargar los productos.");

    const retryButton = wrapper.findAll("button").find((btn) => btn.text().includes("Reintentar"));
    expect(retryButton).toBeDefined();

    await retryButton!.trigger("click");
    await flushPromises();

    expect(getCatalogMock).toHaveBeenCalledTimes(2);
    expect(wrapper.text()).toContain("No hay productos para mostrar todavía.");
  });
});
