import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import AdminHeader from "./AdminHeader.vue";

const store = vi.hoisted(() => ({
  profile: { name: "Ana Administradora", email: "ana@example.com" },
  loading: false,
  error: null as string | null,
  signout: vi.fn(),
}));
const routeMock = vi.hoisted(() => ({ path: "/admin/products" }));
vi.mock("@/stores/authStore", () => ({ useAuthStore: () => store }));
vi.mock("vue-router", () => ({ useRoute: () => routeMock }));

describe("AdminHeader", () => {
  it("muestra perfil mínimo e inicia el logout OIDC sin tokens", async () => {
    const wrapper = mount(AdminHeader, {
      global: {
        stubs: {
          RouterLink: {
            props: ["to"],
            template: '<a :href="to"><slot /></a>',
          },
          DarkModeToggle: true,
        },
      },
    });
    expect(wrapper.text()).toContain("Ana Administradora");
    expect(wrapper.text()).toContain("ana@example.com");
    expect(wrapper.find('a[href="/settings/profile"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain("token");
    await wrapper.get('button[aria-label="Cerrar sesión"]').trigger("click");
    expect(store.signout).toHaveBeenCalledOnce();
  });

  it("agrupa navegación en pilares operativos y abre/cierra el menú de Catálogo", async () => {
    const wrapper = mount(AdminHeader, {
      global: {
        stubs: {
          RouterLink: {
            props: ["to"],
            template: '<a :href="to"><slot /></a>',
          },
          DarkModeToggle: true,
        },
      },
    });

    const botonCatalogo = wrapper.get('button[aria-controls="admin-nav-group-catalogo"]');
    expect(botonCatalogo.text()).toContain("Catálogo");
    expect(botonCatalogo.attributes("aria-expanded")).toBe("false");
    expect(wrapper.find("#admin-nav-group-catalogo").exists()).toBe(false);

    await botonCatalogo.trigger("click");
    expect(botonCatalogo.attributes("aria-expanded")).toBe("true");
    const menuCatalogo = wrapper.get("#admin-nav-group-catalogo");
    expect(menuCatalogo.text()).toContain("Productos");
    expect(menuCatalogo.text()).toContain("Componentes");
    expect(menuCatalogo.text()).toContain("Catalogador IA");

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await wrapper.vm.$nextTick();
    expect(wrapper.find("#admin-nav-group-catalogo").exists()).toBe(false);
    wrapper.unmount();
  });

  it("resalta Pedidos en lugar de Catálogo en rutas de pedidos por producto", () => {
    routeMock.path = "/admin/products/2/orders/4";
    const wrapper = mount(AdminHeader, {
      global: {
        stubs: {
          RouterLink: {
            props: ["to"],
            template: '<a :href="to"><slot /></a>',
          },
          DarkModeToggle: true,
        },
      },
    });

    const botonPedidos = wrapper.get('button[aria-controls="admin-nav-group-pedidos"]');
    const botonCatalogo = wrapper.get('button[aria-controls="admin-nav-group-catalogo"]');
    expect(botonPedidos.classes()).toContain("bg-brand-surface");
    expect(botonCatalogo.classes()).not.toContain("bg-brand-surface");

    routeMock.path = "/admin/products";
    wrapper.unmount();
  });
});
