import { h, defineComponent, reactive, nextTick } from "vue";
import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LandingNavbar from "./LandingNavbar.vue";

const authStore = vi.hoisted(() => ({
  initialized: true,
  authenticated: false,
  error: null as string | null,
  profile: null as {
    given_name?: string;
    name?: string;
    preferred_username?: string;
    email?: string;
  } | null,
  hasAnyRole: vi.fn(),
  signout: vi.fn(),
}));

const darkMode = vi.hoisted(() => ({
  isDark: false,
  toggle: vi.fn(),
}));

const currentRoute = vi.hoisted(() => ({
  path: "/",
}));

vi.mock("@/stores/authStore", () => ({
  ADMIN_ROLES: ["admin", "AdminAniaIdentity"],
  useAuthStore: () => reactive(authStore),
}));

vi.mock("@/composables/useDarkMode", () => ({
  useDarkMode: () => darkMode,
}));

vi.mock("vue-router", () => ({
  RouterLink: defineComponent({
    name: "RouterLink",
    inheritAttrs: false,
    props: {
      to: { type: [String, Object], required: true },
    },
    setup(props, { attrs, slots }) {
      return () =>
        h(
          "a",
          {
            ...attrs,
            href: typeof props.to === "string" ? props.to : props.to.path,
          },
          slots.default?.(),
        );
    },
  }),
  useRoute: () => reactive(currentRoute),
}));

const mountNavbar = (attachToBody = false) =>
  mount(LandingNavbar, attachToBody ? { attachTo: document.body } : undefined);

const buttonsWithText = (wrapper: ReturnType<typeof mount>, text: string) =>
  wrapper.findAll("button").filter((button) => button.text().trim() === text);

const openMobileMenu = async (wrapper: ReturnType<typeof mount>) => {
  const trigger = wrapper.get('button[aria-controls="mobile-nav-menu"]');
  await trigger.trigger("click");
  return trigger;
};

const openDesktopAccountMenu = async (wrapper: ReturnType<typeof mount>) => {
  const trigger = wrapper.get("#desktop-account-trigger");
  await trigger.trigger("click");
  return trigger;
};

beforeEach(() => {
  authStore.initialized = true;
  authStore.authenticated = false;
  authStore.error = null;
  authStore.profile = null;
  authStore.hasAnyRole.mockReset().mockReturnValue(false);
  authStore.signout.mockReset().mockResolvedValue(undefined);
  darkMode.isDark = false;
  darkMode.toggle.mockReset();
  currentRoute.path = "/";
});

describe("LandingNavbar authentication, order CTA, and account menu", () => {
  it("shows order CTA and quiet login link for anonymous users in desktop and mobile menu", async () => {
    const wrapper = mountNavbar();

    expect(wrapper.findAll('a[href="/pedido"]')).toHaveLength(1);
    expect(wrapper.get('a[href="/pedido"]').text().trim()).toBe("Cotizar");
    expect(wrapper.findAll('a[href="/login"]')).toHaveLength(1);
    expect(wrapper.findAll('a[href="/register"]')).toHaveLength(0);
    expect(wrapper.text()).not.toContain("Admin");
    expect(buttonsWithText(wrapper, "Cerrar sesión")).toHaveLength(0);

    await openMobileMenu(wrapper);

    expect(wrapper.findAll('a[href="/pedido"]')).toHaveLength(2);
    expect(wrapper.get("#mobile-nav-menu").text()).toContain("Solicitar cotización");
    expect(wrapper.findAll('a[href="/login"]')).toHaveLength(2);
    expect(wrapper.findAll('a[href="/register"]')).toHaveLength(0);
    expect(wrapper.get("#mobile-nav-menu").text()).toContain("Modo oscuro");
  });

  it("shows loading placeholder while auth store is initializing", () => {
    authStore.initialized = false;
    const wrapper = mountNavbar();

    expect(
      wrapper.find('[data-testid="auth-loading-placeholder"]').exists(),
    ).toBe(true);
    expect(wrapper.findAll('a[href="/login"]')).toHaveLength(0);
  });

  it("groups buyer identity and logout inside compact desktop account menu with keyboard support", async () => {
    authStore.authenticated = true;
    authStore.profile = { given_name: "Valeria" };
    authStore.hasAnyRole.mockReturnValue(false);
    const wrapper = mountNavbar(true);

    expect(wrapper.findAll('a[href="/login"]')).toHaveLength(0);
    const trigger = wrapper.get("#desktop-account-trigger");
    expect(trigger.text()).toContain("Valeria");
    expect(wrapper.find("#desktop-account-menu").exists()).toBe(false);

    await openDesktopAccountMenu(wrapper);
    const menu = wrapper.get("#desktop-account-menu");
    expect(menu.attributes("role")).toBe("menu");
    expect(menu.text()).toContain("Valeria");
    expect(menu.text()).not.toContain("Admin");
    expect(buttonsWithText(wrapper, "Cerrar sesión")).toHaveLength(1);

    // Escape closes desktop account menu and restores focus to trigger
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await nextTick();
    await nextTick();
    expect(wrapper.find("#desktop-account-menu").exists()).toBe(false);
    expect(document.activeElement).toBe(trigger.element);

    // Re-open and click logout
    await openDesktopAccountMenu(wrapper);
    await buttonsWithText(wrapper, "Cerrar sesión")[0]!.trigger("click");
    expect(authStore.signout).toHaveBeenCalledOnce();

    wrapper.unmount();
  });

  it("groups Admin link and logout inside desktop account menu and mobile drawer for admins", async () => {
    authStore.authenticated = true;
    authStore.profile = { name: "Ania" };
    authStore.hasAnyRole.mockReturnValue(true);
    currentRoute.path = "/admin/products";
    const wrapper = mountNavbar();

    await openDesktopAccountMenu(wrapper);
    await openMobileMenu(wrapper);

    const adminLinks = wrapper
      .findAll("a")
      .filter((link) => link.text().trim() === "Admin");
    expect(adminLinks).toHaveLength(2);
    expect(
      adminLinks.every((link) => link.attributes("href") === "/admin/products"),
    ).toBe(true);
    expect(
      adminLinks.every((link) => link.attributes("aria-current") === "page"),
    ).toBe(true);
    expect(wrapper.find("#desktop-account-menu hr").exists()).toBe(true);
    expect(wrapper.findAll('a[href="/login"]')).toHaveLength(0);
    expect(buttonsWithText(wrapper, "Cerrar sesión")).toHaveLength(2);
  });

  it("keeps 'Saliendo…' reachable during async signout even after synchronous session clear and surfaces errors", async () => {
    let resolveSignout!: () => void;
    authStore.authenticated = true;
    authStore.profile = { given_name: "Valeria" };
    authStore.signout.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          authStore.authenticated = false;
          resolveSignout = () => {
            authStore.error = "No se pudo cerrar sesión. Inténtalo de nuevo.";
            resolve();
          };
        }),
    );

    const wrapper = mountNavbar();
    await openDesktopAccountMenu(wrapper);
    const logoutBtn = buttonsWithText(wrapper, "Cerrar sesión")[0]!;

    const clickPromise = logoutBtn.trigger("click");
    await nextTick();

    // Even though authStore.authenticated flipped false synchronously, Saliendo… stays visible
    expect(wrapper.get("#desktop-account-trigger").text()).toContain(
      "Saliendo…",
    );
    expect(wrapper.findAll('a[href="/login"]')).toHaveLength(0);

    resolveSignout();
    await clickPromise;
    await nextTick();

    const alert = wrapper.get('[role="alert"]');
    expect(alert.text()).toContain(
      "No se pudo cerrar sesión. Inténtalo de nuevo.",
    );

    await alert.get("button").trigger("click");
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });
});

describe("LandingNavbar accessibility, overlay drawer, backdrop, and focus management", () => {
  it("renders solid header without backdrop-filter trap, fixed scrollable drawer, backdrop dismiss, and Escape focus restore", async () => {
    currentRoute.path = "/categoria/postres";
    const wrapper = mountNavbar(true);

    const header = wrapper.get("header");
    expect(header.classes()).not.toContain("backdrop-blur-sm");
    expect(wrapper.get('a[href="#main-content"]').text().trim()).toBe(
      "Saltar al contenido principal",
    );
    expect(wrapper.get("nav").attributes("aria-label")).toBe(
      "Navegación principal",
    );
    expect(
      wrapper.findAll('a[aria-label="Ania Hecho a Mano — Inicio"]'),
    ).toHaveLength(2);
    expect(
      wrapper.get('a[href="/categoria/postres"]').attributes("aria-current"),
    ).toBe("page");

    const trigger = await openMobileMenu(wrapper);
    expect(trigger.attributes("aria-expanded")).toBe("true");
    expect(wrapper.find('[data-testid="mobile-nav-backdrop"]').exists()).toBe(
      true,
    );

    const mobileMenu = wrapper.get("#mobile-nav-menu");
    expect(mobileMenu.classes()).toContain("fixed");
    expect(mobileMenu.classes()).toContain("overflow-y-auto");

    // Backdrop click closes menu
    await wrapper.get('[data-testid="mobile-nav-backdrop"]').trigger("click");
    expect(trigger.attributes("aria-expanded")).toBe("false");
    expect(wrapper.find("#mobile-nav-menu").exists()).toBe(false);

    // Re-open and press global Escape -> closes and restores focus to trigger
    await openMobileMenu(wrapper);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await nextTick();
    await nextTick();

    expect(trigger.attributes("aria-expanded")).toBe("false");
    expect(wrapper.find("#mobile-nav-menu").exists()).toBe(false);
    expect(document.activeElement).toBe(trigger.element);

    wrapper.unmount();
  });
});
