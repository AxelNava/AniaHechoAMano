import { describe, expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import ChatAdjuntarImagen from "@/components/chat/ChatAdjuntarImagen.vue";

// ────────────────────────────────────────────────────────────────────────────
// Control de adjuntar imagen del compositor (T18): input accesible, vista
// previa, quitar y error visible. Emite el data-URI listo para el backend.
// ────────────────────────────────────────────────────────────────────────────

async function seleccionar(wrapper: ReturnType<typeof mount>, archivo: File): Promise<void> {
  const input = wrapper.get<HTMLInputElement>('[data-test="chat-imagen-input"]');
  Object.defineProperty(input.element, "files", { value: [archivo], configurable: true });
  await input.trigger("change");
  await flushPromises();
  await new Promise((r) => setTimeout(r, 0));
  await flushPromises();
}

describe("ChatAdjuntarImagen (T18)", () => {
  it("muestra la vista previa y emite el data-URI al adjuntar una imagen válida", async () => {
    const wrapper = mount(ChatAdjuntarImagen);

    await seleccionar(wrapper, new File([new Uint8Array(8)], "desayuno.png", { type: "image/png" }));

    const preview = wrapper.get<HTMLImageElement>('[data-test="chat-imagen-preview"]');
    expect(preview.attributes("alt")).toBe("Imagen adjunta: desayuno.png");
    const eventos = wrapper.emitted("cambio") as unknown[][];
    const ultimo = eventos.at(-1)?.[0] as { dataUri: string } | null;
    expect(ultimo?.dataUri.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("muestra el error y no emite imagen cuando el archivo no es válido", async () => {
    const wrapper = mount(ChatAdjuntarImagen);

    await seleccionar(wrapper, new File(["x"], "notas.txt", { type: "text/plain" }));

    expect(wrapper.get('[role="alert"]').text()).toBe(
      "Solo puedes adjuntar imágenes JPG, PNG, WEBP o GIF.",
    );
    expect(wrapper.find('[data-test="chat-imagen-preview"]').exists()).toBe(false);
  });

  it("quitar elimina la vista previa y emite null", async () => {
    const wrapper = mount(ChatAdjuntarImagen);
    await seleccionar(wrapper, new File([new Uint8Array(8)], "a.png", { type: "image/png" }));

    await wrapper.get('[data-test="chat-imagen-quitar"]').trigger("click");

    expect(wrapper.find('[data-test="chat-imagen-preview"]').exists()).toBe(false);
    expect((wrapper.emitted("cambio") as unknown[][]).at(-1)?.[0]).toBeNull();
  });
});
