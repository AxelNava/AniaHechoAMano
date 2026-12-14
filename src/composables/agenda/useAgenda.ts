import { computed, reactive, ref } from "vue";
import { toast } from "vue-sonner";
import { disponibilidadApi } from "@/services/disponibilidad/disponibilidadApi";
import type {
  AgendaConfigDto,
  BloqueoDto,
  CreateBloqueoDto,
  ImpactoBloqueoDto,
  TipoBloqueoAgenda,
} from "@/types/disponibilidad/agendaDto";
import type { DiaISO, MesISO } from "@/components/ui/calendar";

type BloqueoManualDto = BloqueoDto & {
  tipo: TipoBloqueoAgenda;
  origen: "MANUAL";
  emergencia_id: null;
  eliminable_individualmente: true;
};

const esBloqueoManualEliminable = (bloqueo: BloqueoDto): bloqueo is BloqueoManualDto =>
  bloqueo.origen === "MANUAL" && bloqueo.eliminable_individualmente;

const pad2 = (n: number) => String(n).padStart(2, "0");

const mesActualISO = (): MesISO => {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${pad2(hoy.getMonth() + 1)}`;
};

/** Anticipación mínima permitida por pedido (en horas, mismo día). */
export const MIN_HORAS_ANTICIPACION = 8;

const resolverHorasDesdeConfig = (data: Pick<AgendaConfigDto, "dias_anticipacion_min" | "horas_anticipacion_min">) => {
  if (typeof data.horas_anticipacion_min === "number" && data.horas_anticipacion_min >= MIN_HORAS_ANTICIPACION) {
    return data.horas_anticipacion_min;
  }
  return data.dias_anticipacion_min <= 0 ? MIN_HORAS_ANTICIPACION : data.dias_anticipacion_min * 24;
};

/**
 * Estado y side-effects de la vista de agenda del admin: el singleton
 * `agenda_config` (capacidad/anticipación) y el CRUD de `agenda_bloqueo`.
 *
 * Se apoya en `toast` para el feedback (el bug conocido de `useLoadingButton`
 * hace poco fiable su estado success/error). Mantiene la vista como superficie
 * de composición: toda la orquestación vive aquí.
 */
export function useAgenda() {
  // --- Configuración ---
  const config = ref<AgendaConfigDto | null>(null);
  const cargandoConfig = ref(false);
  const guardandoConfig = ref(false);
  const errorConfig = ref("");

  // Modelo editable, independiente del singleton cargado.
  const form = reactive<{
    capacidad_minutos_dia: number;
    dias_anticipacion_min: number;
    horas_anticipacion_min: number;
  }>({
    capacidad_minutos_dia: 480,
    dias_anticipacion_min: 2,
    horas_anticipacion_min: 48,
  });

  const cargarConfig = async () => {
    cargandoConfig.value = true;
    errorConfig.value = "";
    try {
      const data = await disponibilidadApi.getConfig();
      if (data) {
        config.value = data;
        form.capacidad_minutos_dia = data.capacidad_minutos_dia;
        form.dias_anticipacion_min = data.dias_anticipacion_min;
        form.horas_anticipacion_min = resolverHorasDesdeConfig(data);
      }
    } catch (e) {
      errorConfig.value =
        e instanceof Error ? e.message : "No se pudo cargar la configuración de agenda.";
    } finally {
      cargandoConfig.value = false;
    }
  };

  const guardarConfig = async () => {
    // El v-model del Input puede entregar string; coercionamos antes de validar/enviar
    // (el backend valida `@IsInt`, un string rompería la validación).
    const capacidad = Number(form.capacidad_minutos_dia);
    const horas = Number(form.horas_anticipacion_min);

    if (!Number.isInteger(capacidad) || capacidad < 1) {
      toast.error("La capacidad diaria debe ser un entero de al menos 1 minuto.");
      return;
    }
    if (!Number.isInteger(horas) || horas < MIN_HORAS_ANTICIPACION) {
      toast.error(
        `La anticipación mínima debe ser un entero de al menos ${MIN_HORAS_ANTICIPACION} horas (mismo día).`,
      );
      return;
    }

    const dias = horas <= MIN_HORAS_ANTICIPACION ? 0 : Math.ceil(horas / 24);
    const horasNormalizadas = dias === 0 ? MIN_HORAS_ANTICIPACION : dias * 24;

    guardandoConfig.value = true;
    try {
      const actualizada = await disponibilidadApi.updateConfig({
        capacidad_minutos_dia: capacidad,
        horas_anticipacion_min: horasNormalizadas,
        dias_anticipacion_min: dias,
      });
      config.value = actualizada;
      form.capacidad_minutos_dia = actualizada.capacidad_minutos_dia;
      form.dias_anticipacion_min = actualizada.dias_anticipacion_min;
      form.horas_anticipacion_min = resolverHorasDesdeConfig(actualizada);
      toast.success("Configuración de agenda guardada.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar la configuración.");
    } finally {
      guardandoConfig.value = false;
    }
  };

  // --- Bloqueos ---
  // Se cargan todos (son pocos: feriados/días personales) para poder pintarlos
  // en cualquier mes del calendario sin recargar al navegar.
  const todosLosBloqueos = ref<BloqueoDto[]>([]);
  const cargandoBloqueos = ref(false);
  const errorBloqueos = ref("");
  const mesVisible = ref<MesISO>(mesActualISO());

  const bloqueos = computed(() => todosLosBloqueos.value.filter(esBloqueoManualEliminable));
  const bloqueosPorFecha = computed(
    () => new Map(bloqueos.value.map((b) => [b.fecha, b] as const)),
  );
  const emergenciaBloqueoPorFecha = computed(
    () =>
      new Map(
        todosLosBloqueos.value
          .filter((b) => b.origen === "EMERGENCIA")
          .map((b) => [b.fecha, b] as const),
      ),
  );
  const diasBloqueados = computed<DiaISO[]>(() => todosLosBloqueos.value.map((b) => b.fecha));
  const bloqueosParaLista = computed(() =>
    [...todosLosBloqueos.value].sort(
      (a, b) =>
        Number(a.origen === "EMERGENCIA") - Number(b.origen === "EMERGENCIA") ||
        a.fecha.localeCompare(b.fecha) ||
        a.id - b.id,
    ),
  );

  const impactoBloqueo = ref<ImpactoBloqueoDto | null>(null);
  const cargandoImpactoBloqueo = ref(false);
  const errorImpactoBloqueo = ref("");
  let tokenImpactoBloqueo = 0;

  const limpiarImpactoBloqueo = () => {
    tokenImpactoBloqueo += 1;
    impactoBloqueo.value = null;
    cargandoImpactoBloqueo.value = false;
    errorImpactoBloqueo.value = "";
  };

  const consultarImpactoBloqueo = async (fecha: DiaISO): Promise<boolean> => {
    const token = ++tokenImpactoBloqueo;
    impactoBloqueo.value = null;
    errorImpactoBloqueo.value = "";
    cargandoImpactoBloqueo.value = true;

    try {
      const impacto = await disponibilidadApi.getImpactoBloqueo(fecha);
      if (token !== tokenImpactoBloqueo) return false;
      impactoBloqueo.value = impacto;
      return true;
    } catch (error) {
      if (token !== tokenImpactoBloqueo) return false;
      errorImpactoBloqueo.value =
        error instanceof Error
          ? error.message
          : "No se pudo verificar el impacto sobre los pedidos.";
      return false;
    } finally {
      if (token === tokenImpactoBloqueo) cargandoImpactoBloqueo.value = false;
    }
  };

  const cargarBloqueos = async () => {
    cargandoBloqueos.value = true;
    errorBloqueos.value = "";
    try {
      todosLosBloqueos.value = await disponibilidadApi.getBloqueos();
    } catch (e) {
      errorBloqueos.value =
        e instanceof Error ? e.message : "No se pudieron cargar los días bloqueados.";
    } finally {
      cargandoBloqueos.value = false;
    }
  };

  const guardandoBloqueo = ref(false);

  const crearBloqueo = async (dto: CreateBloqueoDto): Promise<boolean> => {
    guardandoBloqueo.value = true;
    try {
      await disponibilidadApi.createBloqueo(dto);
      await cargarBloqueos();
      toast.success("Día bloqueado.");
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo bloquear el día.");
      return false;
    } finally {
      guardandoBloqueo.value = false;
    }
  };

  const eliminarBloqueo = async (bloqueo: BloqueoDto): Promise<boolean> => {
    if (bloqueo.origen !== "MANUAL" || !bloqueo.eliminable_individualmente) return false;

    guardandoBloqueo.value = true;
    try {
      await disponibilidadApi.deleteBloqueo(bloqueo.id);
      await cargarBloqueos();
      toast.success("Bloqueo eliminado.");
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo eliminar el bloqueo.");
      return false;
    } finally {
      guardandoBloqueo.value = false;
    }
  };

  const cargarTodo = async () => {
    await Promise.all([cargarConfig(), cargarBloqueos()]);
  };

  return {
    // config
    config,
    form,
    cargandoConfig,
    guardandoConfig,
    errorConfig,
    cargarConfig,
    guardarConfig,
    // bloqueos
    bloqueos,
    bloqueosParaLista,
    cargandoBloqueos,
    errorBloqueos,
    cargarBloqueos,
    mesVisible,
    bloqueosPorFecha,
    emergenciaBloqueoPorFecha,
    diasBloqueados,
    guardandoBloqueo,
    impactoBloqueo,
    cargandoImpactoBloqueo,
    errorImpactoBloqueo,
    consultarImpactoBloqueo,
    limpiarImpactoBloqueo,
    crearBloqueo,
    eliminarBloqueo,
    // carga inicial
    cargarTodo,
  };
}

/** Etiquetas en español para los tipos de bloqueo (para selects y badges). */
export const TIPO_BLOQUEO_LABELS: Record<TipoBloqueoAgenda, string> = {
  FERIADO: "Feriado",
  PERSONAL: "Personal",
  OCUPADO: "Ocupado",
};
