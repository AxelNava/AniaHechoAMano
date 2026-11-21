import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { defineComponent, nextTick, ref } from "vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import {
  CLAVE_POSICION_BURBUJA,
  MARGEN_BURBUJA,
  TAMANO_BURBUJA,
  limitarPosicionBurbuja,
  posicionPorDefectoBurbuja,
  useChatBubblePosition,
} from "@/composables/chat/useChatBubblePosition";

// ────────────────────────────────────────────────────────────────────────────
// Burbuja del chat (T8, S9): posición flotante, persistida en localStorage y
// siempre dentro del viewport. Se ejercita la composable real con un huésped
// mínimo y eventos de puntero reales, nunca su almacenamiento interno.
// ────────────────────────────────────────────────────────────────────────────

const ANCHO_PANTALLA = 1024;
const ALTO_PANTALLA = 768;
const MAX_X = ANCHO_PANTALLA - TAMANO_BURBUJA - MARGEN_BURBUJA;
const MAX_Y = ALTO_PANTALLA - TAMANO_BURBUJA - MARGEN_BURBUJA;

const limitePantalla = { ancho: ANCHO_PANTALLA, alto: ALTO_PANTALLA };

function redimensionarVentana(ancho: number, alto: number): void {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: ancho });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    writable: true,
    value: alto,
  });
  window.dispatchEvent(new Event("resize"));
}

function leerPosicionGuardada(): { x: number; y: number } | null {
  const crudo = localStorage.getItem(CLAVE_POSICION_BURBUJA);
  return crudo ? (JSON.parse(crudo) as { x: number; y: number }) : null;
}

function guardarPosicion(posicion: { x: number; y: number }): void {
  localStorage.setItem(CLAVE_POSICION_BURBUJA, JSON.stringify(posicion));
}

const Huesped = defineComponent({
  setup() {
    const contenedor = ref<HTMLElement | null>(null);
    const { posicion } = useChatBubblePosition({ contenedor });

    return { contenedor, posicion };
  },
  template: `<div><div ref="contenedor" data-test="burbuja" :style="{ left: posicion.x + 'px', top: posicion.y + 'px' }" /></div>`,
});

function montarHuesped(): VueWrapper {
  return mount(Huesped, { attachTo: document.body }) as VueWrapper;
}

function elementoBurbuja(wrapper: VueWrapper): HTMLElement {
  return wrapper.get('[data-test="burbuja"]').element as HTMLElement;
}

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

describe("limitación de la posición de la burbuja", () => {
  it("limita una posición que queda fuera del viewport", () => {
    expect(limitarPosicionBurbuja({ x: -120, y: 5000 }, limitePantalla)).toEqual({
      x: MARGEN_BURBUJA,
      y: MAX_Y,
    });
  });

  it("mantiene intacta una posición que ya cabe en el viewport", () => {
    expect(limitarPosicionBurbuja({ x: 300, y: 200 }, limitePantalla)).toEqual({ x: 300, y: 200 });
  });

  it("ubica la posición por defecto en la esquina inferior derecha", () => {
    expect(posicionPorDefectoBurbuja(limitePantalla)).toEqual({ x: MAX_X, y: MAX_Y });
  });
});

describe("useChatBubblePosition — posición persistida de la burbuja", () => {
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    redimensionarVentana(ANCHO_PANTALLA, ALTO_PANTALLA);
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.body.innerHTML = "";
  });

  it("restaura la posición guardada al montar", async () => {
    guardarPosicion({ x: 120, y: 80 });

    wrapper = montarHuesped();
    await nextTick();

    const burbuja = elementoBurbuja(wrapper);
    expect(burbuja.style.left).toBe("120px");
    expect(burbuja.style.top).toBe("80px");
  });

  it("restaura y limita una posición guardada que quedó fuera de pantalla", async () => {
    guardarPosicion({ x: 4000, y: -80 });

    wrapper = montarHuesped();
    await nextTick();

    const burbuja = elementoBurbuja(wrapper);
    expect(burbuja.style.left).toBe(`${MAX_X}px`);
    expect(burbuja.style.top).toBe(`${MARGEN_BURBUJA}px`);
  });

  it("usa la esquina inferior derecha cuando no hay posición guardada", async () => {
    wrapper = montarHuesped();
    await nextTick();

    const burbuja = elementoBurbuja(wrapper);
    expect(burbuja.style.left).toBe(`${MAX_X}px`);
    expect(burbuja.style.top).toBe(`${MAX_Y}px`);
  });

  it("persiste la nueva posición al terminar el arrastre", async () => {
    guardarPosicion({ x: 200, y: 200 });

    wrapper = montarHuesped();
    await nextTick();

    const burbuja = elementoBurbuja(wrapper);
    simularRectangulo(burbuja, 200, 200);
    arrastrar(burbuja, [210, 210], [410, 310]);

    await nextTick();

    expect(burbuja.style.left).toBe("400px");
    expect(burbuja.style.top).toBe("300px");
    expect(leerPosicionGuardada()).toEqual({ x: 400, y: 300 });
  });

  it("no deja que el arrastre saque la burbuja del viewport", async () => {
    guardarPosicion({ x: 200, y: 200 });

    wrapper = montarHuesped();
    await nextTick();

    const burbuja = elementoBurbuja(wrapper);
    simularRectangulo(burbuja, 200, 200);
    arrastrar(burbuja, [210, 210], [5000, -500]);

    await nextTick();

    expect(burbuja.style.left).toBe(`${MAX_X}px`);
    expect(burbuja.style.top).toBe(`${MARGEN_BURBUJA}px`);
    expect(leerPosicionGuardada()).toEqual({ x: MAX_X, y: MARGEN_BURBUJA });
  });

  it("vuelve a limitar la posición cuando la ventana se hace más pequeña", async () => {
    guardarPosicion({ x: 900, y: 600 });

    wrapper = montarHuesped();
    await nextTick();

    const burbuja = elementoBurbuja(wrapper);
    expect(burbuja.style.left).toBe("900px");

    redimensionarVentana(480, 400);
    await nextTick();
    await nextTick();

    expect(burbuja.style.left).toBe(`${480 - TAMANO_BURBUJA - MARGEN_BURBUJA}px`);
    expect(burbuja.style.top).toBe(`${400 - TAMANO_BURBUJA - MARGEN_BURBUJA}px`);
    // Un cambio de ventana no reescribe la preferencia del usuario.
    expect(leerPosicionGuardada()).toEqual({ x: 900, y: 600 });
  });
});
