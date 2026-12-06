import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import ChatPanel from "@/components/chat/ChatPanel.vue";
import {
  enviarMensajeBot,
  obtenerConversacionActiva,
} from "@/services/chat/botService";

vi.mock("@/services/chat/botService", () => ({
  enviarMensajeBot: vi.fn(),
  obtenerConversacionActiva: vi.fn(),
}));

const enviarMock = vi.mocked(enviarMensajeBot);
const historialMock = vi.mocked(obtenerConversacionActiva);

async function seleccionarImagen(wrapper: ReturnType<typeof mount>, archivo: File): Promise<void> {
  const input = wrapper.get<HTMLInputElement>('[data-test="chat-imagen-input"]');
  Object.defineProperty(input.element, "files", { value: [archivo], configurable: true });
  await input.trigger("change");
  await flushPromises();
  await new Promise((r) => setTimeout(r, 0));
  await flushPromises();
}

describe("ChatPanel (T18)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    historialMock.mockResolvedValue({
      conversacion_id: null,
      estado: null,
      mensajes: [],
    });
  });

  it("envía texto con imagen adjunta, muestra la imagen en el hilo y el rango aproximado", async () => {
    enviarMock.mockResolvedValueOnce({
      conversacion_id: "conv-1",
      estado_conversacion: "ACTIVA",
      mensaje: "Ese desayuno ronda entre $350 y $450 aproximados (confirmado por la administradora).",
      rango: {
        disponible: true,
        precio_minimo: 350,
        precio_maximo: 450,
        moneda: "MXN",
        aproximado: true,
        fuente: "analogos",
        analogos_usados: 2,
      },
      herramientas_usadas: ["analizarImagen", "calcularRango"],
      derivar_a_asesor: false,
    });

    const wrapper = mount(ChatPanel, { props: { id: "panel-test" } });
    await flushPromises();

    await seleccionarImagen(
      wrapper,
      new File([new Uint8Array(8)], "desayuno.png", { type: "image/png" }),
    );
    await wrapper.get('[data-test="chat-input"]').setValue("¿Me harías este desayuno?");
    await wrapper.get('[data-test="chat-form"]').trigger("submit");
    await flushPromises();

    expect(enviarMock).toHaveBeenCalledTimes(1);
    expect(enviarMock.mock.calls[0][0]).toMatchObject({
      mensaje: "¿Me harías este desayuno?",
    });
    expect(enviarMock.mock.calls[0][0].imagen?.startsWith("data:image/png;base64,")).toBe(true);

    expect(wrapper.find('[data-test="chat-mensaje-imagen"]').exists()).toBe(true);
    expect(wrapper.get('[data-test="chat-rango"]').text()).toContain("350");
    expect(wrapper.get('[data-test="chat-rango"]').text()).toContain("450");
  });

  it("muestra aviso de derivación cuando el bot indica derivar_a_asesor", async () => {
    enviarMock.mockResolvedValueOnce({
      conversacion_id: "conv-2",
      estado_conversacion: "HANDOFF",
      mensaje: "Te paso con la administradora para el pago en efectivo.",
      herramientas_usadas: ["escalarAHumano"],
      derivar_a_asesor: true,
    });

    const wrapper = mount(ChatPanel, { props: { id: "panel-test" } });
    await flushPromises();

    await wrapper.get('[data-test="chat-input"]').setValue("Quiero pagar en efectivo");
    await wrapper.get('[data-test="chat-form"]').trigger("submit");
    await flushPromises();

    expect(wrapper.find('[data-test="chat-handoff"]').exists()).toBe(true);
  });

  it("muestra error accesible cuando falla el envío", async () => {
    enviarMock.mockRejectedValueOnce(new Error("El asistente no está configurado."));

    const wrapper = mount(ChatPanel, { props: { id: "panel-test" } });
    await flushPromises();

    await wrapper.get('[data-test="chat-input"]').setValue("Hola");
    await wrapper.get('[data-test="chat-form"]').trigger("submit");
    await flushPromises();

    expect(wrapper.get('[data-test="chat-error"]').text()).toContain(
      "El asistente no está configurado.",
    );
  });

  it("muestra aviso de iniciar sesión, oculta el compositor y no carga historial si no está autenticado", async () => {
    const wrapper = mount(ChatPanel, { props: { id: "panel-test", autenticado: false } });
    await flushPromises();

    expect(historialMock).not.toHaveBeenCalled();
    expect(wrapper.get('[data-test="chat-requiere-sesion"]').text()).toContain("Inicia sesión");
    expect(wrapper.find('[data-test="chat-form"]').exists()).toBe(false);

    await wrapper.get('[data-test="chat-iniciar-sesion"]').trigger("click");
    expect(wrapper.emitted("iniciarSesion")).toHaveLength(1);
  });
});
