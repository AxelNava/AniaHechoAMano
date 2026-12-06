import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { createMemoryHistory, createRouter, type Router } from "vue-router";
import type { UserProfile } from "oidc-client-ts";
import ChatBubble from "@/components/chat/ChatBubble.vue";
import { CLAVE_BURBUJA_OCULTA } from "@/composables/chat/useChatBubbleVisibility";
import {
  CLAVE_POSICION_BURBUJA,
  MARGEN_BURBUJA,
  TAMANO_BURBUJA,
} from "@/composables/chat/useChatBubblePosition";
import { useAuthStore } from "@/stores/authStore";

// ────────────────────────────────────────────────────────────────────────────
// Burbuja del chat (T8, S8 y S9): flotante, arrastrable, ocultable, visible en
// rutas públicas (con o sin sesión; al abrir sin sesión pide iniciar sesión).
// ────────────────────────────────────────────────────────────────────────────

const ANCHO_PANTALLA = 1024;
const ALTO_PANTALLA = 768;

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
    ],
  });

interface OpcionesMontaje {
  ruta?: string;
  conSesion?: boolean;
  adjuntar?: boolean;
}

interface Escenario {
  wrapper: VueWrapper;
  pinia: Pinia;
  router: Router;
  auth: ReturnType<typeof useAuthStore>;
}

async function montar(opciones: OpcionesMontaje = {}): Promise<Escenario> {
  const { ruta = "/", conSesion = true, adjuntar = false } = opciones;

  const pinia = createPinia();
  setActivePinia(pinia);

  const auth = useAuthStore(pinia);
  if (conSesion) auth.user = { profile: perfilComprador };

  const router = crearRouterPrueba();
  await router.push(ruta);
  await router.isReady();

  const wrapper = mount(ChatBubble, {
    attachTo: adjuntar ? document.body : undefined,
    global: { plugins: [pinia, router] },
  }) as VueWrapper;

  await nextTick();

  return { wrapper, pinia, router, auth };
}

const selector = {
  burbuja: '[data-test="chat-burbuja"]',
  boton: '[data-test="chat-burbuja-boton"]',
  ocultar: '[data-test="chat-burbuja-ocultar"]',
  restaurar: '[data-test="chat-burbuja-restaurar"]',
  panel: '[data-test="chat-panel"]',
  cerrarPanel: '[data-test="chat-panel-cerrar"]',
  requiereSesion: '[data-test="chat-requiere-sesion"]',
  iniciarSesion: '[data-test="chat-iniciar-sesion"]',
  form: '[data-test="chat-form"]',
};

function simularRectangulo(elemento: HTMLElement, x: number, y: number): void {
  elemento.getBoundingClientRect = () =>
    ({
      x,
      y,
      left: x,
      top: y,
      right: x + TAMANO_BURBUJA,
      bottom: y + TAMANO_BURBUJA,
      width: TAMANO_BURBUJA,
      height: TAMANO_BURBUJA,
      toJSON: () => ({}),
    }) as DOMRect;
}

function arrastrar(elemento: HTMLElement, desde: [number, number], hasta: [number, number]): void {
  elemento.dispatchEvent(
    new MouseEvent("pointerdown", {
      clientX: desde[0],
      clientY: desde[1],
      button: 0,
      bubbles: true,
    }),
  );
  window.dispatchEvent(
    new MouseEvent("pointermove", { clientX: hasta[0], clientY: hasta[1], bubbles: true }),
  );
  window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
}

function leerPosicionGuardada(): { x: number; y: number } | null {
  const crudo = localStorage.getItem(CLAVE_POSICION_BURBUJA);
  return crudo ? (JSON.parse(crudo) as { x: number; y: number }) : null;
}

describe("ChatBubble", () => {
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: ANCHO_PANTALLA,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      writable: true,
      value: ALTO_PANTALLA,
    });
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.body.innerHTML = "";
  });

  it("renderiza una burbuja flotante en la posición guardada", async () => {
    localStorage.setItem(CLAVE_POSICION_BURBUJA, JSON.stringify({ x: 140, y: 90 }));

    const escenario = await montar();
    wrapper = escenario.wrapper;

    const burbuja = wrapper.get(selector.burbuja).element as HTMLElement;
    expect(burbuja.classList.contains("fixed")).toBe(true);
    expect(burbuja.style.left).toBe("140px");
    expect(burbuja.style.top).toBe("90px");

    const boton = wrapper.get(selector.boton);
    expect(boton.element.tagName).toBe("BUTTON");
    expect(boton.attributes("aria-expanded")).toBe("false");
  });

  it("coloca la burbuja en la esquina inferior derecha cuando no hay posición guardada", async () => {
    const escenario = await montar();
    wrapper = escenario.wrapper;

    const burbuja = wrapper.get(selector.burbuja).element as HTMLElement;
    expect(burbuja.style.left).toBe(`${ANCHO_PANTALLA - TAMANO_BURBUJA - MARGEN_BURBUJA}px`);
    expect(burbuja.style.top).toBe(`${ALTO_PANTALLA - TAMANO_BURBUJA - MARGEN_BURBUJA}px`);
  });

  it("alterna el panel del chat con el botón y expone aria-expanded", async () => {
    const escenario = await montar();
    wrapper = escenario.wrapper;

    const boton = wrapper.get(selector.boton);
    const idPanel = boton.attributes("aria-controls");
    expect(idPanel).toBeTruthy();

    await boton.trigger("click");
    await nextTick();

    expect(boton.attributes("aria-expanded")).toBe("true");
    const panel = wrapper.get(selector.panel);
    expect(panel.attributes("id")).toBe(idPanel);
    expect(panel.attributes("role")).toBe("dialog");
    expect(wrapper.get('[role="status"]').text()).toContain("disponible");

    await boton.trigger("click");
    await nextTick();

    expect(boton.attributes("aria-expanded")).toBe("false");
    expect(wrapper.find(selector.panel).exists()).toBe(false);
  });

  it("cierra el panel con Escape y devuelve el foco al botón de la burbuja", async () => {
    const escenario = await montar({ adjuntar: true });
    wrapper = escenario.wrapper;

    await wrapper.get(selector.boton).trigger("click");
    await nextTick();

    expect(document.activeElement).toBe(wrapper.get(selector.cerrarPanel).element);

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await nextTick();

    expect(wrapper.find(selector.panel).exists()).toBe(false);
    expect(document.activeElement).toBe(wrapper.get(selector.boton).element);
  });

  it("oculta la burbuja, conserva la preferencia y la muestra de nuevo desde el control accesible", async () => {
    const primero = await montar();
    wrapper = primero.wrapper;

    await wrapper.get(selector.ocultar).trigger("click");
    await nextTick();

    expect(wrapper.find(selector.burbuja).exists()).toBe(false);
    expect(localStorage.getItem(CLAVE_BURBUJA_OCULTA)).toBe("true");
    const controlRestaurar = wrapper.get(selector.restaurar);
    expect(controlRestaurar.element.tagName).toBe("BUTTON");
    expect(controlRestaurar.text()).toContain("Mostrar");

    wrapper.unmount();

    const segundo = await montar();
    wrapper = segundo.wrapper;

    expect(wrapper.find(selector.burbuja).exists()).toBe(false);
    expect(wrapper.find(selector.restaurar).exists()).toBe(true);

    await wrapper.get(selector.restaurar).trigger("click");
    await nextTick();

    expect(wrapper.find(selector.burbuja).exists()).toBe(true);
    expect(localStorage.getItem(CLAVE_BURBUJA_OCULTA)).toBe("false");
  });

  it("renderiza la burbuja sin sesión y al abrir pide iniciar sesión", async () => {
    const escenario = await montar({ ruta: "/about", conSesion: false });
    wrapper = escenario.wrapper;

    expect(wrapper.find(selector.burbuja).exists()).toBe(true);

    await wrapper.get(selector.boton).trigger("click");
    await nextTick();

    expect(wrapper.find(selector.panel).exists()).toBe(true);
    expect(wrapper.get(selector.requiereSesion).text()).toContain("Inicia sesión");
    expect(wrapper.find(selector.form).exists()).toBe(false);

    await wrapper.get(selector.iniciarSesion).trigger("click");
    await flushPromises();

    expect(escenario.router.currentRoute.value.path).toBe("/login");
    expect(escenario.router.currentRoute.value.query.returnUrl).toBe("/about");
  });

  it("mantiene la burbuja visible al cerrar sesión y muestra el aviso en el panel", async () => {
    const escenario = await montar();
    wrapper = escenario.wrapper;
    expect(wrapper.find(selector.burbuja).exists()).toBe(true);

    await wrapper.get(selector.boton).trigger("click");
    await nextTick();
    expect(wrapper.find(selector.form).exists()).toBe(true);

    escenario.auth.user = null;
    await nextTick();

    expect(wrapper.find(selector.burbuja).exists()).toBe(true);
    expect(wrapper.find(selector.requiereSesion).exists()).toBe(true);
    expect(wrapper.find(selector.form).exists()).toBe(false);
  });

  it("se oculta en rutas de administración y de acceso, y reaparece en una pública", async () => {
    const escenario = await montar();
    wrapper = escenario.wrapper;
    expect(wrapper.find(selector.burbuja).exists()).toBe(true);

    await escenario.router.push("/admin/products");
    await nextTick();
    expect(wrapper.find(selector.burbuja).exists()).toBe(false);

    await escenario.router.push("/login");
    await nextTick();
    expect(wrapper.find(selector.burbuja).exists()).toBe(false);

    await escenario.router.push("/pedido");
    await nextTick();
    expect(wrapper.find(selector.burbuja).exists()).toBe(true);
  });

  it("persiste la posición al arrastrar y el arrastre no abre el panel", async () => {
    localStorage.setItem(CLAVE_POSICION_BURBUJA, JSON.stringify({ x: 200, y: 200 }));

    const escenario = await montar();
    wrapper = escenario.wrapper;
    await nextTick();

    const burbuja = wrapper.get(selector.burbuja).element as HTMLElement;
    const boton = wrapper.get(selector.boton).element as HTMLElement;
    simularRectangulo(boton, 200, 200);

    arrastrar(boton, [210, 210], [310, 260]);
    await nextTick();

    expect(burbuja.style.left).toBe("300px");
    expect(burbuja.style.top).toBe("250px");
    expect(leerPosicionGuardada()).toEqual({ x: 300, y: 250 });

    await wrapper.get(selector.boton).trigger("click");
    await nextTick();
    expect(wrapper.find(selector.panel).exists()).toBe(false);

    await wrapper.get(selector.boton).trigger("click");
    await nextTick();
    expect(wrapper.find(selector.panel).exists()).toBe(true);
  });
});
