import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import ConversacionesAdminView from "@/views/ConversacionesAdminView.vue";
import {
  cerrarConversacionAdmin,
  listarConversacionesAdmin,
  obtenerConversacionAdmin,
} from "@/services/chat/botService";

vi.mock("@/services/chat/botService", () => ({
  listarConversacionesAdmin: vi.fn(),
  obtenerConversacionAdmin: vi.fn(),
  cerrarConversacionAdmin: vi.fn(),
}));

const listarMock = vi.mocked(listarConversacionesAdmin);
const detalleMock = vi.mocked(obtenerConversacionAdmin);
const cerrarMock = vi.mocked(cerrarConversacionAdmin);

describe("ConversacionesAdminView (T11)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lista conversaciones, carga el detalle al seleccionar y permite cerrar una derivada", async () => {
    listarMock.mockResolvedValueOnce([
      {
        id: "conv-1",
        cliente_id: 5,
        cliente_nombre: "Ana Pérez",
        estado: "HANDOFF",
        iniciado_en: "2026-11-29T18:00:00.000Z",
        ultimo_mensaje: "Quiero pagar en efectivo",
        ultimo_mensaje_en: "2026-11-29T18:05:00.000Z",
      },
    ]);
    detalleMock.mockResolvedValueOnce({
      id: "conv-1",
      cliente_id: 5,
      cliente_nombre: "Ana Pérez",
      cliente_telefono: "5512345678",
      estado: "HANDOFF",
      iniciado_en: "2026-11-29T18:00:00.000Z",
      cerrado_en: null,
      mensajes: [
        {
          id: 1,
          rol: "CLIENTE",
          texto: "Quiero pagar en efectivo",
          derivo_a_asesor: false,
          creado_en: "2026-11-29T18:05:00.000Z",
        },
      ],
    });
    cerrarMock.mockResolvedValueOnce({ id: "conv-1", estado: "CERRADA" });

    const wrapper = mount(ConversacionesAdminView);
    await flushPromises();

    expect(wrapper.text()).toContain("Ana Pérez");
    expect(wrapper.text()).toContain("Derivada");

    await wrapper.get('[data-test="conv-item-conv-1"]').trigger("click");
    await flushPromises();

    expect(detalleMock).toHaveBeenCalledWith("conv-1");
    expect(wrapper.text()).toContain("5512345678");
    expect(wrapper.text()).toContain("Quiero pagar en efectivo");

    await wrapper.get('[data-test="conv-cerrar"]').trigger("click");
    await flushPromises();

    expect(cerrarMock).toHaveBeenCalledWith("conv-1");
    expect(wrapper.text()).toContain("Cerrada");
  });

  it("filtra por estado HANDOFF al pulsar el filtro correspondiente", async () => {
    listarMock.mockResolvedValue([]);

    const wrapper = mount(ConversacionesAdminView);
    await flushPromises();

    await wrapper.get('[data-test="filtro-HANDOFF"]').trigger("click");
    await flushPromises();

    expect(listarMock).toHaveBeenLastCalledWith("HANDOFF");
  });
});
