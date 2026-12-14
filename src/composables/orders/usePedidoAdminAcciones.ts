import { computed, ref, watch } from "vue";
import { toast } from "vue-sonner";
import { OrdersApi } from "@/services/orders/ordersApi";
import { useDisponibilidad } from "@/composables/pedido/useDisponibilidad";
import type { CotizarLineaDto } from "@/types/orders/cotizarPedidoDto";
import type { PedidoDetalleDto } from "@/types/orders/orderHistoryDto";
import type { DiaISO } from "@/components/ui/calendar";
import {
  esMontoValidoDosDecimales,
  normalizarMontoAlSalir,
  redondearMontoDosDecimales,
  sanitizarMontoDosDecimales,
} from "@/utils/currencyInput";

export {
  esMontoValidoDosDecimales,
  normalizarMontoAlSalir,
  redondearMontoDosDecimales,
  sanitizarMontoDosDecimales,
};

type DialogoAdmin = "confirmar" | "cotizar" | null;

/**
 * Línea editable en el diálogo de cotización. `precio` se gestiona como texto
 * decimal (`inputmode="decimal"`) limitado a 2 decimales para evitar precisión
 * sobrante y spinners nativos de `<input type="number">`; `tiempo` se enlaza a
 * un `<Input v-model.number>`. El valor inicial nulo del backend se normaliza a `""`.
 */
interface LineaCotizarEditable {
  producto_pedido_id: number;
  descripcion: string;
  precio: number | string;
  tiempo: number | string;
}

/** Normaliza una fecha del backend (ISO date o timestamp) a `YYYY-MM-DD`. */
const aDiaISO = (fecha: string | null): DiaISO | null => (fecha ? fecha.slice(0, 10) : null);

/**
 * Acciones ADMIN sobre un pedido (confirmar / cotizar), con su estado de
 * diálogo, formularios y el calendario de disponibilidad asociado.
 *
 * - `pedido` es un getter reactivo al detalle actual de la vista.
 * - `onExito` recibe el detalle actualizado que devuelve el backend, para que la
 *   vista refresque sin un segundo round-trip.
 *
 * Se apoya en `toast` para el feedback (el estado success/error de
 * `useLoadingButton` es poco fiable por su bug conocido).
 */
export function usePedidoAdminAcciones(
  pedido: () => PedidoDetalleDto | null,
  onExito: (detalle: PedidoDetalleDto) => void,
) {
  const ordersApi = new OrdersApi();

  const dialogo = ref<DialogoAdmin>(null);
  const guardando = ref(false);
  const errorAccion = ref("");

  // Fecha elegida en el calendario: opcional al confirmar, obligatoria al cotizar.
  const fechaElegida = ref<DiaISO | null>(null);
  const lineasCotizar = ref<LineaCotizarEditable[]>([]);

  // Minutos que alimentan la disponibilidad del calendario: al cotizar usa los
  // tiempos que el admin edita; al confirmar, los tiempos congelados del pedido.
  const minutosEstimados = computed<number>(() => {
    const p = pedido();
    if (!p) return 0;
    if (dialogo.value === "cotizar") {
      return lineasCotizar.value.reduce((suma, l) => suma + (Number(l.tiempo) || 0), 0);
    }
    return p.productos.reduce((suma, l) => suma + (l.tiempo_total_estimado_minutos ?? 0), 0);
  });

  const disponibilidad = useDisponibilidad(minutosEstimados);

  const puedeConfirmar = computed(() => pedido()?.estado === "PENDIENTE_CONFIRMACION");
  const puedeCotizar = computed(() => pedido()?.estado === "COTIZANDO");

  const abrirConfirmar = () => {
    const p = pedido();
    if (!p) return;
    errorAccion.value = "";
    disponibilidad.evaluacion.value = null;
    // Preselecciona la fecha solicitada por el cliente (si la hay) y posiciona el calendario en su mes.
    const diaSugerido = aDiaISO(p.fecha_entrega_solicitada);
    fechaElegida.value = diaSugerido;
    if (diaSugerido) {
      disponibilidad.mesVisible.value = diaSugerido.slice(0, 7);
    }
    dialogo.value = "confirmar";
    // Reevalúa siempre al abrir, incluso si otro pedido compartía la misma fecha.
    void disponibilidad.evaluarFecha(diaSugerido);
  };

  const abrirCotizar = () => {
    const p = pedido();
    if (!p) return;
    errorAccion.value = "";
    disponibilidad.evaluacion.value = null;
    lineasCotizar.value = p.productos.map((linea) => ({
      producto_pedido_id: linea.id,
      descripcion: linea.descripcion_cliente,
      precio:
        linea.precio_fijado_admin !== null && linea.precio_fijado_admin !== undefined
          ? redondearMontoDosDecimales(linea.precio_fijado_admin)
          : "",
      tiempo: linea.tiempo_total_estimado_minutos ?? "",
    }));
    fechaElegida.value = null;
    dialogo.value = "cotizar";
  };

  const cerrar = () => {
    dialogo.value = null;
    errorAccion.value = "";
    disponibilidad.evaluacion.value = null;
  };

  const confirmar = async () => {
    const p = pedido();
    if (!p) return;
    guardando.value = true;
    errorAccion.value = "";
    try {
      const detalle = await ordersApi.confirmarPedido(
        p.id,
        fechaElegida.value ? { fecha_entrega_acordada: fechaElegida.value } : {},
      );
      toast.success("Pedido confirmado.");
      onExito(detalle);
      cerrar();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "No se pudo confirmar el pedido.";
      errorAccion.value = msg;
      toast.error(msg);
    } finally {
      guardando.value = false;
    }
  };

  const cotizar = async () => {
    const p = pedido();
    if (!p) return;

    if (!fechaElegida.value) {
      toast.error("Elige una fecha de entrega disponible.");
      return;
    }
    // Validamos que cada línea tenga un monto ≥ 0 y con máximo 2 decimales.
    const precioInvalido = lineasCotizar.value.some((l) => !esMontoValidoDosDecimales(l.precio));
    if (precioInvalido) {
      toast.error("Fija un precio válido (≥ 0, máximo 2 decimales) para cada línea.");
      return;
    }

    const lineas: CotizarLineaDto[] = lineasCotizar.value.map((l) => {
      const tiempoNum = Number(l.tiempo);
      const incluyeTiempo = String(l.tiempo).trim() !== "" && Number.isFinite(tiempoNum);
      return {
        producto_pedido_id: l.producto_pedido_id,
        precio_fijado_admin: Number(l.precio),
        ...(incluyeTiempo ? { tiempo_total_estimado_minutos: tiempoNum } : {}),
      };
    });

    guardando.value = true;
    errorAccion.value = "";
    try {
      const detalle = await ordersApi.cotizarPedido(p.id, {
        fecha_entrega_acordada: fechaElegida.value,
        lineas,
      });
      toast.success("Pedido cotizado.");
      onExito(detalle);
      cerrar();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "No se pudo cotizar el pedido.";
      errorAccion.value = msg;
      toast.error(msg);
    } finally {
      guardando.value = false;
    }
  };

  // Reevalúa la fecha elegida cuando cambia el día o los minutos estimados mientras
  // haya un panel abierto (evita que una evaluación previa quede obsoleta).
  watch([fechaElegida, minutosEstimados], ([fecha]) => {
    if (dialogo.value) void disponibilidad.evaluarFecha(fecha);
  });

  return {
    dialogo,
    guardando,
    errorAccion,
    fechaElegida,
    lineasCotizar,
    minutosEstimados,
    disponibilidad,
    puedeConfirmar,
    puedeCotizar,
    abrirConfirmar,
    abrirCotizar,
    cerrar,
    confirmar,
    cotizar,
  };
}
