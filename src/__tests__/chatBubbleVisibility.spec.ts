import { beforeEach, describe, expect, it } from "vitest";
import { defineComponent, nextTick } from "vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { createMemoryHistory, createRouter, type Router } from "vue-router";
import type { UserProfile } from "oidc-client-ts";
import {
  CLAVE_BURBUJA_OCULTA,
  esRutaPermitidaParaChat,
  useChatBubbleVisibility,
} from "@/composables/chat/useChatBubbleVisibility";
import { useAuthStore } from "@/stores/authStore";

// ────────────────────────────────────────────────────────────────────────────
// Burbuja del chat (T8, S8): sólo con sesión y sólo en rutas públicas.
// ────────────────────────────────────────────────────────────────────────────

const perfilComprador = {
  sub: "usuario-comprador",
  name: "Ana",
  role: "comprador",
} as unknown as UserProfile;

const RutaVacia = { template: "<div />" };

const crearRouterPrueba = (): Router =>
  createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "welcome", component: RutaVacia },
      { path: "/categoria/:slug", name: "category-catalog", component: RutaVacia },
      {
        path: "/categoria/:slug/producto/:id",
        name: "producto-detalle",
        component: RutaVacia,
      },
      { path: "/about", name: "about", component: RutaVacia },
      {
        path: "/pedido",
        name: "pedido-wizard",
        component: RutaVacia,
        meta: { requiresAuth: true, allowAnonymous: true },
      },
      {
        path: "/admin/products",
        name: "admin-products",
        component: RutaVacia,
        meta: { requiresAuth: true },
      },
      { path: "/login", name: "login", component: RutaVacia },
      { path: "/auth/callback", name: "auth-callback", component: RutaVacia },
      { path: "/sin-permisos", name: "forbidden", component: RutaVacia },
    ],
  });

const Huesped = defineComponent({
  setup() {
    const { visible, oculta, ocultar, mostrar } = useChatBubbleVisibility();
    return { visible, oculta, ocultar, mostrar };
  },
  template: `<div>
    <span v-if="visible" data-test="visible" />
    <span v-if="oculta" data-test="oculta" />
  </div>`,
});

interface Escenario {
  wrapper: VueWrapper;
  pinia: Pinia;
  router: Router;
}

async function montar(rutaInicial: string, conSesion: boolean): Promise<Escenario> {
  const pinia = createPinia();
  setActivePinia(pinia);

  if (conSesion) {
    useAuthStore(pinia).user = { profile: perfilComprador };
  }

  const router = crearRouterPrueba();
  await router.push(rutaInicial);
  await router.isReady();

  const wrapper = mount(Huesped, { global: { plugins: [pinia, router] } }) as VueWrapper;
  await nextTick();

  return { wrapper, pinia, router };
}

const esVisible = (wrapper: VueWrapper): boolean => wrapper.find('[data-test="visible"]').exists();

describe("esRutaPermitidaParaChat", () => {
  it.each([
    "/",
    "/categoria/pinatas",
    "/categoria/pinatas/producto/12",
    "/about",
    "/pedido",
    "/pedido/seguimiento/token-123",
  ])("permite la burbuja en la ruta pública %s", (ruta) => {
    expect(esRutaPermitidaParaChat({ path: ruta, name: null, meta: {} })).toBe(true);
  });

  it.each([
    "/admin",
    "/admin/products",
    "/admin/agenda",
    "/login",
    "/register",
    "/auth/callback",
    "/auth/logout-callback",
    "/sin-permisos",
    "/settings/profile",
    "/forgot-password",
  ])("oculta la burbuja en %s", (ruta) => {
    expect(esRutaPermitidaParaChat({ path: ruta, name: null, meta: {} })).toBe(false);
  });

  it("oculta la burbuja en rutas que exigen sesión sin permitir acceso anónimo", () => {
    expect(
      esRutaPermitidaParaChat({ path: "/cuenta", name: null, meta: { requiresAuth: true } }),
    ).toBe(false);
    expect(
      esRutaPermitidaParaChat({
        path: "/pedido",
        name: "pedido-wizard",
        meta: { requiresAuth: true, allowAnonymous: true },
      }),
    ).toBe(true);
  });

  it("oculta la burbuja mientras la ruta no está resuelta", () => {
    expect(esRutaPermitidaParaChat(null)).toBe(false);
  });
});

describe("useChatBubbleVisibility — sesión y ruta", () => {
  let escenario: Escenario | undefined;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("no muestra la burbuja sin sesión aunque la ruta sea pública", async () => {
    escenario = await montar("/", false);

    expect(esVisible(escenario.wrapper)).toBe(false);
  });

  it("muestra la burbuja con sesión en una ruta pública", async () => {
    escenario = await montar("/", true);

    expect(esVisible(escenario.wrapper)).toBe(true);
  });

  it("desaparece de forma reactiva cuando la sesión se limpia y vuelve al iniciarla", async () => {
    escenario = await montar("/", true);
    const auth = useAuthStore(escenario.pinia);
    expect(esVisible(escenario.wrapper)).toBe(true);

    auth.user = null;
    await nextTick();
    expect(esVisible(escenario.wrapper)).toBe(false);

    auth.user = { profile: perfilComprador };
    await nextTick();
    expect(esVisible(escenario.wrapper)).toBe(true);
  });

  it("no muestra la burbuja en una ruta de administración aunque haya sesión", async () => {
    escenario = await montar("/admin/products", true);

    expect(esVisible(escenario.wrapper)).toBe(false);
  });

  it("se oculta al navegar a una ruta no permitida y reaparece al volver a una pública", async () => {
    escenario = await montar("/", true);
    expect(esVisible(escenario.wrapper)).toBe(true);

    await escenario.router.push("/admin/products");
    await nextTick();
    expect(esVisible(escenario.wrapper)).toBe(false);

    await escenario.router.push("/about");
    await nextTick();
    expect(esVisible(escenario.wrapper)).toBe(true);
  });

  it("persiste la preferencia de ocultar y de volver a mostrar la burbuja", async () => {
    escenario = await montar("/", true);

    (escenario.wrapper.vm as unknown as { ocultar: () => void }).ocultar();
    await nextTick();
    expect((escenario.wrapper.vm as unknown as { oculta: boolean }).oculta).toBe(true);
    expect(localStorage.getItem(CLAVE_BURBUJA_OCULTA)).toBe("true");

    (escenario.wrapper.vm as unknown as { mostrar: () => void }).mostrar();
    await nextTick();
    expect((escenario.wrapper.vm as unknown as { oculta: boolean }).oculta).toBe(false);
    expect(localStorage.getItem(CLAVE_BURBUJA_OCULTA)).toBe("false");
  });
});
