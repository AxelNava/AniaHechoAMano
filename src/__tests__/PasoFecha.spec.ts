import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { usePedidoCliente } from "@/composables/pedido/usePedidoCliente";

// El paso Fecha consulta la disponibilidad real y pinta el calendario shadcn:
// ambas fronteras se sustituyen para observar solo el comportamiento del paso.
const { getDias, evaluar } = vi.hoisted(() => ({
  getDias: vi.fn(),
  evaluar: vi.fn(),
}));

vi.mock("@/services/disponibilidad/disponibilidadApi", () => ({
  disponibilidadApi: { getDias, evaluar },
  DisponibilidadApi: class {
    getDias = getDias;
    evaluar = evaluar;
  },
}));

vi.mock("@/components/ui/calendar", () => ({
  DisponibilidadCalendar: {
    name: "DisponibilidadCalendar",
    props: ["mesVisible", "fechaSeleccionada", "diasDisponibles", "diasDeshabilitados", "minFecha"],
    emits: ["update:mesVisible", "update:fechaSeleccionada"],
    template:
      '<button type="button" data-test="elegir-dia" @click="$emit(\'update:fechaSeleccionada\', \'2026-08-20\')">Elegir día</button>',
  },
}));

import PasoFecha from "@/components/pedido/PasoFecha.vue";

const AVISO_SIN_TIEMPO = "se confirman al cotizar";

const montar = (minutosTotales: number | null) =>
  mount(PasoFecha, { props: { minutosTotales } });

describe("PasoFecha — el paso sigue disponible sin tiempo estimado", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    setActivePinia(createPinia());
    getDias.mockReset();
    evaluar.mockReset();
    getDias.mockResolvedValue({
      desde: "2026-08-01",
      hasta: "2026-08-31",
      min_fecha: "2026-08-10",
      dias_anticipacion_min: 2,
      capacidad_minutos_dia: 480,
      dias: [{ fecha: "2026-08-20", disponible: true, motivos: [] }],
    });
    evaluar.mockResolvedValue({ disponible: true, motivos: [], sugerencias: [] });
  });

  it.each([
    ["cero", 0],
    ["desconocido", null],
  ])(
    "muestra el calendario y un aviso no bloqueante cuando el tiempo es %s",
    async (_caso, minutosTotales) => {
      const wrapper = montar(minutosTotales);
      await flushPromises();

      expect(wrapper.text()).toContain("¿Para cuándo la quieres?");
      expect(wrapper.find('[data-test="elegir-dia"]').exists()).toBe(true);
      expect(wrapper.text()).toContain(AVISO_SIN_TIEMPO);
      // Aviso informativo, nunca un bloqueo con `role="alert"`.
      expect(wrapper.find('[role="alert"]').exists()).toBe(false);

      await wrapper.get('[data-test="elegir-dia"]').trigger("click");
      expect(usePedidoCliente().fechaSolicitada.value).toBe("2026-08-20");
    },
  );

  it("recalcula el tiempo a petición del usuario sin perder el calendario", async () => {
    const wrapper = montar(0);
    await flushPromises();

    const recalcular = wrapper
      .findAll("button")
      .find((boton) => boton.text().trim() === "Reintentar cálculo");
    expect(recalcular).toBeTruthy();

    await recalcular!.trigger("click");

    expect(wrapper.emitted("recalcular")).toHaveLength(1);
  });

  it("muestra el fallo del cálculo en el aviso cuando hubo error", async () => {
    const wrapper = mount(PasoFecha, {
      props: {
        minutosTotales: null,
        errorCalculo: "No pudimos obtener un tiempo válido para revisar la disponibilidad.",
      },
    });
    await flushPromises();

    const avisoError = wrapper.get('[data-testid="pedido-fecha-error-calculo"]');
    expect(avisoError.attributes("role")).toBe("alert");
    expect(avisoError.text()).toContain("No pudimos obtener un tiempo válido");
  });

  it("con un tiempo conocido solo muestra el calendario (comportamiento previo)", async () => {
    const wrapper = montar(120);
    await flushPromises();

    expect(wrapper.text()).toContain("¿Para cuándo la quieres?");
    expect(wrapper.find('[data-test="elegir-dia"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain(AVISO_SIN_TIEMPO);
    expect(
      wrapper.findAll("button").some((boton) => boton.text().trim() === "Reintentar cálculo"),
    ).toBe(false);
    expect(getDias).toHaveBeenCalledTimes(1);
    expect(getDias.mock.calls[0][2]).toBe(120);
  });
});
