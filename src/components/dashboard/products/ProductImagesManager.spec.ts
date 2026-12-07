import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { describe, expect, it } from "vitest";
import ProductImagesManager from "./ProductImagesManager.vue";
import type { ProductImageItem } from "@/types/products/ProductDto";

const sampleImages = (): ProductImageItem[] => [
  {
    id: "img-1",
    previewUrl: "https://example.com/1.jpg",
    existingUrl: "https://example.com/1.jpg",
    alt: "Desayuno sorpresa portada",
    orden: 0,
    isPrimary: true,
  },
  {
    id: "img-2",
    previewUrl: "https://example.com/2.jpg",
    existingUrl: "https://example.com/2.jpg",
    alt: "Detalle de globos",
    orden: 1,
    isPrimary: false,
  },
  {
    id: "img-3",
    previewUrl: "https://example.com/3.jpg",
    existingUrl: "https://example.com/3.jpg",
    alt: "Vista lateral de bandeja",
    orden: 2,
    isPrimary: false,
  },
];

const mountManager = (images = sampleImages()) =>
  mount(ProductImagesManager, {
    props: {
      modelValue: images,
    },
    global: {
      stubs: {
        Teleport: {
          template: "<div><slot /></div>",
        },
      },
    },
  });

const openFirstImage = async (wrapper: ReturnType<typeof mountManager>) => {
  const trigger = wrapper.get('button[aria-label="Ampliar portada del carrusel"]');
  await trigger.trigger("click");
  await nextTick();
};

describe("ProductImagesManager — visualizador de imágenes", () => {
  it("muestra posición 1 / N e insignia de portada al abrir y navega entre fotos reiniciando el zoom", async () => {
    const wrapper = mountManager();
    await openFirstImage(wrapper);

    expect(wrapper.text()).toContain("Desayuno sorpresa portada");
    expect(wrapper.text()).toContain("Portada del carrusel");
    expect(wrapper.text()).toContain("Imagen 1 / 3");

    const prevButton = wrapper.get('button[aria-label="Imagen anterior"]');
    const nextButton = wrapper.get('button[aria-label="Imagen siguiente"]');
    expect(prevButton.attributes("disabled")).toBeDefined();
    expect(nextButton.attributes("disabled")).toBeUndefined();

    // Zoom in before stepping to next image
    const zoomInButton = wrapper.findAll("button").find((b) => b.text().includes("Acercar"))!;
    await zoomInButton.trigger("click");
    await nextTick();
    expect(wrapper.text()).toContain("125%");

    // Step to image 2
    await nextButton.trigger("click");
    await nextTick();
    expect(wrapper.text()).toContain("Detalle de globos");
    expect(wrapper.text()).toContain("Imagen 2 / 3");
    expect(wrapper.text()).toContain("100%");

    // Keyboard navigation with ArrowRight / ArrowLeft
    const dialogContent = wrapper.get('[role="dialog"]');
    await dialogContent.trigger("keydown", { key: "ArrowRight" });
    await nextTick();
    expect(wrapper.text()).toContain("Vista lateral de bandeja");
    expect(wrapper.text()).toContain("Imagen 3 / 3");
    expect(wrapper.get('button[aria-label="Imagen siguiente"]').attributes("disabled")).toBeDefined();

    await dialogContent.trigger("keydown", { key: "ArrowLeft" });
    await nextTick();
    expect(wrapper.text()).toContain("Detalle de globos");
    expect(wrapper.text()).toContain("Imagen 2 / 3");
  });

  it("mantiene Restablecer y Alejar deshabilitados al 100%, usa lienzo semántico y corrige cursor/touch-none", async () => {
    const wrapper = mountManager();
    await openFirstImage(wrapper);

    const scroller = wrapper.get('[role="region"]');
    expect(scroller.classes()).toContain("bg-viewer-canvas");
    expect(scroller.classes()).toContain("cursor-zoom-in");
    expect(scroller.classes()).not.toContain("cursor-grab");
    expect(scroller.classes()).not.toContain("touch-none");
    expect(scroller.attributes("tabindex")).toBe("0");

    const zoomOutButton = wrapper.findAll("button").find((b) => b.text().includes("Alejar"))!;
    const resetButton = wrapper.findAll("button").find((b) => b.text().includes("Restablecer"))!;
    expect(zoomOutButton.attributes("disabled")).toBeDefined();
    expect(resetButton.attributes("disabled")).toBeDefined();
    expect(resetButton.classes()).not.toContain("bg-brand-cta");

    // Double click zooms to 200% and activates grab cursor + touch-none + enables Reset/ZoomOut
    await scroller.trigger("dblclick", { clientX: 100, clientY: 100 });
    await nextTick();

    expect(wrapper.text()).toContain("200%");
    expect(scroller.classes()).toContain("cursor-grab");
    expect(scroller.classes()).toContain("touch-none");
    expect(zoomOutButton.attributes("disabled")).toBeUndefined();
    expect(resetButton.attributes("disabled")).toBeUndefined();

    // Keyboard panning updates scroll offsets when zoomed
    scroller.element.scrollLeft = 100;
    scroller.element.scrollTop = 100;
    await scroller.trigger("keydown", { key: "ArrowRight" });
    await scroller.trigger("keydown", { key: "ArrowDown" });
    expect(scroller.element.scrollLeft).toBe(164);
    expect(scroller.element.scrollTop).toBe(164);

    // Double click again resets to 100%
    await scroller.trigger("dblclick");
    await nextTick();
    expect(wrapper.text()).toContain("100%");
    expect(resetButton.attributes("disabled")).toBeDefined();
  });

  it("amplía el área táctil del botón de cierre en DialogContent", async () => {
    const wrapper = mountManager();
    await openFirstImage(wrapper);

    const closeButton = wrapper
      .findAll("button")
      .find((button) => button.text().trim() === "Cerrar");
    expect(closeButton).toBeDefined();
    expect(closeButton!.classes()).toContain("size-9");
  });
});
