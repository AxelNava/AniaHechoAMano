import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import type { UserProfile } from "oidc-client-ts";
import router from "@/router";
import ChatBubble from "@/components/chat/ChatBubble.vue";
import {
  CLAVE_BURBUJA_OCULTA,
  esRutaPermitidaParaChat,
  leerBurbujaOculta,
} from "@/composables/chat/useChatBubbleVisibility";
import {
  CLAVE_POSICION_BURBUJA,
  MARGEN_BURBUJA,
  TAMANO_BURBUJA,
  leerPosicionBurbuja,
  limitarPosicionBurbuja,
} from "@/composables/chat/useChatBubblePosition";
import { useAuthStore } from "@/stores/authStore";

const perfil = { sub: "u", name: "Ana", role: "comprador" } as unknown as UserProfile;
const MAX_X = 1024 - TAMANO_BURBUJA - MARGEN_BURBUJA;
const MAX_Y = 768 - TAMANO_BURBUJA - MARGEN_BURBUJA;
const sel = '[data-test="chat-burbuja"]';
const boton = '[data-test="chat-burbuja-boton"]';
const panel = '[data-test="chat-panel"]';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1024 });
  Object.defineProperty(window, "innerHeight", { configurable: true, writable: true, value: 768 });
});

describe("S8/S9 · la regla de ruta coincide con el meta del router real", () => {
  it("ninguna ruta con requiresAuth sin allowAnonymous permite la burbuja", () => {
    const infractoras = router
      .getRoutes()
      .filter((r) => r.meta?.requiresAuth === true && r.meta?.allowAnonymous !== true)
      .filter((r) => esRutaPermitidaParaChat({ path: r.path, name: r.name, meta: r.meta as never }))
      .map((r) => r.path);
    expect(infractoras).toEqual([]);
  });

  it.each(["/", "/about", "/pedido", "/pedido/seguimiento/:token", "/pedido/confirmacion/:ref"])(
    "permite %s",
    (p) => {
      const r = router.resolve(p);
      expect(esRutaPermitidaParaChat({ path: r.path, name: r.name, meta: r.meta as never })).toBe(
        true,
      );
    },
  );

  it.each([
    "/admin/products",
    "/admin/dashboard",
    "/settings/profile",
    "/login",
    "/register",
    "/sin-permisos",
  ])("oculta %s", (p) => {
    const r = router.resolve(p);
    expect(esRutaPermitidaParaChat({ path: r.path, name: r.name, meta: r.meta as never })).toBe(
      false,
    );
  });
});

describe("S9 · almacenamiento corrupto no rompe la burbuja", () => {
  it.each([
    "no-es-json",
    "null",
    "[]",
    "{}",
    '{"x":"10","y":20}',
    '{"x":null,"y":1}',
    '{"x":1e999,"y":5}',
  ])("descarta la posición %s", (crudo) => {
    localStorage.setItem(CLAVE_POSICION_BURBUJA, crudo);
    expect(leerPosicionBurbuja()).toBeNull();
  });

  it("acota negativos, gigantes y ventana diminuta", () => {
    expect(limitarPosicionBurbuja({ x: -5000, y: 999999 }, { ancho: 1024, alto: 768 })).toEqual({
      x: MARGEN_BURBUJA,
      y: MAX_Y,
    });
    expect(limitarPosicionBurbuja({ x: NaN, y: Infinity }, { ancho: 1024, alto: 768 })).toEqual({
      x: MARGEN_BURBUJA,
      y: MARGEN_BURBUJA,
    });
    expect(limitarPosicionBurbuja({ x: 500, y: 500 }, { ancho: 60, alto: 60 })).toEqual({
      x: MARGEN_BURBUJA,
      y: MARGEN_BURBUJA,
    });
  });

  it.each(["TRUE", "1", "yes", " true", "", "false"])("no oculta con %j", (crudo) => {
    localStorage.setItem(CLAVE_BURBUJA_OCULTA, crudo);
    expect(leerBurbujaOculta()).toBe(false);
  });
});

describe("S8/S9 · burbuja montada", () => {
  let wrapper: VueWrapper | undefined;

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.body.innerHTML = "";
  });

  async function montar() {
    const pinia = createPinia();
    setActivePinia(pinia);
    useAuthStore(pinia).user = { profile: perfil };
    wrapper = mount(ChatBubble, {
      global: { plugins: [pinia, router] },
    }) as VueWrapper;
    await nextTick();
    return wrapper;
  }

  it("con posición corrupta dibuja la esquina por defecto", async () => {
    localStorage.setItem(CLAVE_POSICION_BURBUJA, '{"x":"a","y":null}');
    const el = (await montar()).get(sel).element as HTMLElement;
    expect([el.style.left, el.style.top]).toEqual([`${MAX_X}px`, `${MAX_Y}px`]);
  });

  it("un arrastre que suelta fuera del botón no consume el clic siguiente", async () => {
    const w = await montar();
    const b = w.get(boton).element as HTMLElement;
    b.getBoundingClientRect = () =>
      ({ x: 100, y: 100, left: 100, top: 100, right: 156, bottom: 156, width: 56, height: 56, toJSON: () => ({}) }) as DOMRect;
    b.dispatchEvent(
      new MouseEvent("pointerdown", { clientX: 110, clientY: 110, button: 0, bubbles: true }),
    );
    window.dispatchEvent(
      new MouseEvent("pointermove", { clientX: 5000, clientY: 5000, bubbles: true }),
    );
    window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    await nextTick();
    expect(w.find(panel).exists()).toBe(false);
    b.dispatchEvent(
      new MouseEvent("pointerdown", { clientX: 110, clientY: 110, button: 0, bubbles: true }),
    );
    window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    b.click();
    await nextTick();
    expect(w.find(panel).exists()).toBe(true);
  });

  it("perder la sesión mantiene la burbuja y muestra el aviso de iniciar sesión en el panel", async () => {
    const w = await montar();
    (w.get(boton).element as HTMLElement).click();
    await nextTick();
    expect(w.find(panel).exists()).toBe(true);
    useAuthStore().user = null;
    await nextTick();
    expect(w.find(sel).exists()).toBe(true);
    expect(w.find(panel).exists()).toBe(true);
    expect(w.find('[data-test="chat-requiere-sesion"]').exists()).toBe(true);
    expect(w.find('[data-test="chat-form"]').exists()).toBe(false);
  });
});
