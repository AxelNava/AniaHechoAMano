<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { AlertTriangle, CalendarClock, ChevronDown, Trash2, X } from "lucide-vue-next";
import { DisponibilidadCalendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  useAgenda,
  MIN_HORAS_ANTICIPACION,
  TIPO_BLOQUEO_LABELS,
} from "@/composables/agenda/useAgenda";
import { useBloqueosEmergencia } from "@/composables/agenda/useBloqueosEmergencia";
import { formatDate, formatDiaISO } from "@/utils/orderDisplay";
import type { BloqueoDto, TipoBloqueoAgenda } from "@/types/disponibilidad/agendaDto";
import type {
  BloqueoEmergenciaDetalleDto,
  BloqueoEmergenciaListItemDto,
  CreateBloqueoEmergenciaDto,
} from "@/types/disponibilidad/emergenciaDto";
import type { DiaISO } from "@/components/ui/calendar";

const {
  config,
  form,
  cargandoConfig,
  guardandoConfig,
  errorConfig,
  cargarConfig,
  guardarConfig,
  mesVisible,
  bloqueosParaLista,
  cargandoBloqueos,
  errorBloqueos,
  cargarBloqueos,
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
  cargarTodo,
} = useAgenda();

const TIPOS: TipoBloqueoAgenda[] = ["FERIADO", "PERSONAL", "OCUPADO"];

const {
  emergencias,
  cargandoLista: cargandoEmergencias,
  creando: creandoEmergencia,
  cargarEmergencias,
  crearEmergencia,
} = useBloqueosEmergencia();

const hoyISO = computed<DiaISO>(() => {
  const hoy = new Date();
  const pad2 = (n: number) => String(n).padStart(2, "0");
  return `${hoy.getFullYear()}-${pad2(hoy.getMonth() + 1)}-${pad2(hoy.getDate())}`;
});

// --- Configuración: equivalencia en horas, anticipación (horas/días) y cambios sin guardar ---
const equivalenciaHoras = computed(() => {
  const minutos = Number(form.capacidad_minutos_dia);
  if (!Number.isFinite(minutos) || minutos < 1) return "";
  const horas = Math.floor(minutos / 60);
  const resto = Math.round(minutos % 60);
  if (horas === 0) return `${resto} min`;
  if (resto === 0) return `${horas} h`;
  return `${horas} h ${resto} min`;
});

type UnidadAnticipacion = "HORAS" | "DIAS";
const unidadAnticipacion = ref<UnidadAnticipacion>(
  form.horas_anticipacion_min > MIN_HORAS_ANTICIPACION ? "DIAS" : "HORAS",
);

const sincronizarUnidadDesdeHoras = (horas: number) => {
  unidadAnticipacion.value = horas > MIN_HORAS_ANTICIPACION ? "DIAS" : "HORAS";
};

watch(
  config,
  (actual) => {
    if (!actual) return;
    const horas =
      typeof actual.horas_anticipacion_min === "number"
        ? actual.horas_anticipacion_min
        : actual.dias_anticipacion_min <= 0
          ? MIN_HORAS_ANTICIPACION
          : actual.dias_anticipacion_min * 24;
    sincronizarUnidadDesdeHoras(horas);
  },
  { immediate: true },
);

const cambiarUnidadAnticipacion = (unidad: UnidadAnticipacion) => {
  if (unidadAnticipacion.value === unidad) return;
  unidadAnticipacion.value = unidad;
  if (unidad === "HORAS") {
    form.horas_anticipacion_min = MIN_HORAS_ANTICIPACION;
    form.dias_anticipacion_min = 0;
  } else {
    const dias = Math.max(1, Math.ceil(Number(form.horas_anticipacion_min) / 24));
    form.dias_anticipacion_min = dias;
    form.horas_anticipacion_min = dias * 24;
  }
};

const valorAnticipacionInput = computed<number>({
  get() {
    if (unidadAnticipacion.value === "HORAS") {
      return Number(form.horas_anticipacion_min);
    }
    return Math.max(1, Math.ceil(Number(form.horas_anticipacion_min) / 24));
  },
  set(valor) {
    const num = Number(valor);
    if (!Number.isFinite(num)) return;
    if (unidadAnticipacion.value === "HORAS") {
      form.horas_anticipacion_min = num;
      if (num > MIN_HORAS_ANTICIPACION) {
        const dias = Math.max(1, Math.ceil(num / 24));
        form.dias_anticipacion_min = dias;
        form.horas_anticipacion_min = dias * 24;
        unidadAnticipacion.value = "DIAS";
      } else {
        form.dias_anticipacion_min = 0;
      }
    } else {
      const dias = Math.max(1, Math.trunc(num));
      form.dias_anticipacion_min = dias;
      form.horas_anticipacion_min = dias * 24;
    }
  },
});

const resumenAnticipacion = computed(() => {
  const horas = Number(form.horas_anticipacion_min);
  if (!Number.isFinite(horas) || horas < MIN_HORAS_ANTICIPACION) {
    return `Mínimo ${MIN_HORAS_ANTICIPACION} h`;
  }
  if (horas <= MIN_HORAS_ANTICIPACION) {
    return `Mismo día (${MIN_HORAS_ANTICIPACION} h)`;
  }
  const dias = Math.max(1, Math.ceil(horas / 24));
  return `${dias} ${dias === 1 ? "día" : "días"} (${dias * 24} h)`;
});

const configModificada = computed(() => {
  if (!config.value) return true;
  const horasActuales =
    typeof config.value.horas_anticipacion_min === "number"
      ? config.value.horas_anticipacion_min
      : config.value.dias_anticipacion_min <= 0
        ? MIN_HORAS_ANTICIPACION
        : config.value.dias_anticipacion_min * 24;
  return (
    Number(form.capacidad_minutos_dia) !== config.value.capacidad_minutos_dia ||
    Number(form.horas_anticipacion_min) !== horasActuales
  );
});

const descartarCambiosConfig = () => {
  if (!config.value) return;
  const horas =
    typeof config.value.horas_anticipacion_min === "number"
      ? config.value.horas_anticipacion_min
      : config.value.dias_anticipacion_min <= 0
        ? MIN_HORAS_ANTICIPACION
        : config.value.dias_anticipacion_min * 24;
  form.capacidad_minutos_dia = config.value.capacidad_minutos_dia;
  form.dias_anticipacion_min = config.value.dias_anticipacion_min;
  form.horas_anticipacion_min = horas;
  sincronizarUnidadDesdeHoras(horas);
};

// --- Diálogo y formulario de bloqueo de emergencia ---
const dialogEmergenciaAbierto = ref(false);
const formularioEmergencia = reactive<CreateBloqueoEmergenciaDto>({
  desde: "",
  hasta: "",
  motivo: "",
});
const mensajeErrorEmergencia = shallowRef("");
const ultimaEmergenciaCreada = shallowRef<BloqueoEmergenciaDetalleDto | null>(null);

watch(
  () => [formularioEmergencia.desde, formularioEmergencia.hasta],
  () => {
    if (mensajeErrorEmergencia.value) mensajeErrorEmergencia.value = "";
  },
);

const abrirDialogoEmergencia = () => {
  mensajeErrorEmergencia.value = "";
  dialogEmergenciaAbierto.value = true;
};

const validarFormularioEmergencia = (): CreateBloqueoEmergenciaDto | null => {
  const desde = formularioEmergencia.desde.trim();
  const hasta = formularioEmergencia.hasta.trim();

  if (!desde || !hasta) {
    mensajeErrorEmergencia.value = "Indica las fechas de inicio y fin de la emergencia.";
    return null;
  }
  if (desde > hasta) {
    mensajeErrorEmergencia.value = "La fecha «Desde» no puede ser posterior a «Hasta».";
    return null;
  }

  const motivo = formularioEmergencia.motivo?.trim();
  return motivo ? { desde, hasta, motivo } : { desde, hasta };
};

const crearEmergenciaDesdeFormulario = async () => {
  if (creandoEmergencia.value) return;
  const dto = validarFormularioEmergencia();
  if (!dto) return;

  const creada = await crearEmergencia(dto);
  if (!creada) return;

  formularioEmergencia.desde = "";
  formularioEmergencia.hasta = "";
  formularioEmergencia.motivo = "";
  mensajeErrorEmergencia.value = "";
  dialogEmergenciaAbierto.value = false;
  ultimaEmergenciaCreada.value = creada;
  // La emergencia se actualiza en su composable; la agenda necesita su propia recarga.
  await cargarTodo();
};

const formatearRangoEmergencia = (emergencia: BloqueoEmergenciaListItemDto) =>
  `${formatDiaISO(emergencia.desde)} — ${formatDiaISO(emergencia.hasta)}`;

type FiltroEmergencias = "TODAS" | "ACTIVAS" | "RETIRADAS";
const filtroEmergencias = ref<FiltroEmergencias>("TODAS");
const emergenciasExpandidas = ref<Set<number>>(new Set());

const onFiltroEmergencias = (valor: unknown) => {
  if (valor === "TODAS" || valor === "ACTIVAS" || valor === "RETIRADAS") {
    filtroEmergencias.value = valor;
  }
};

const emergenciasActivasCount = computed(
  () => emergencias.value.filter((emergencia) => emergencia.activo).length,
);

const emergenciasVisibles = computed(() => {
  const filtradas = emergencias.value.filter((emergencia) => {
    if (filtroEmergencias.value === "ACTIVAS") return emergencia.activo;
    if (filtroEmergencias.value === "RETIRADAS") return !emergencia.activo;
    return true;
  });

  return [...filtradas].sort(
    (a, b) =>
      Number(b.activo) - Number(a.activo) ||
      a.desde.localeCompare(b.desde) ||
      a.hasta.localeCompare(b.hasta) ||
      a.creado_en.localeCompare(b.creado_en) ||
      a.id - b.id,
  );
});

const emergenciaEstaExpandida = (id: number) => emergenciasExpandidas.value.has(id);

const alternarEmergencia = (id: number) => {
  const siguientes = new Set(emergenciasExpandidas.value);
  if (siguientes.has(id)) siguientes.delete(id);
  else siguientes.add(id);
  emergenciasExpandidas.value = siguientes;
};

// --- Filtro de lista de bloqueos ---
type FiltroBloqueos = "TODOS" | "MANUAL" | "EMERGENCIA";
const filtroBloqueos = ref<FiltroBloqueos>("TODOS");

const bloqueosFiltrados = computed(() => {
  if (filtroBloqueos.value === "MANUAL") {
    return bloqueosParaLista.value.filter((b) => b.origen === "MANUAL");
  }
  if (filtroBloqueos.value === "EMERGENCIA") {
    return bloqueosParaLista.value.filter((b) => b.origen === "EMERGENCIA");
  }
  return bloqueosParaLista.value;
});

// --- Diálogo de bloqueo (crear/eliminar/ver emergencia según el día elegido) ---
const dialogAbierto = ref(false);
const diaSeleccionado = ref<DiaISO | null>(null);
const nuevoTipo = ref<TipoBloqueoAgenda>("FERIADO");
const nuevoMotivo = ref("");

const bloqueoDelDia = computed(() =>
  diaSeleccionado.value ? (bloqueosPorFecha.value.get(diaSeleccionado.value) ?? null) : null,
);

const emergenciaDelDia = computed(() =>
  diaSeleccionado.value
    ? (emergenciaBloqueoPorFecha.value.get(diaSeleccionado.value) ?? null)
    : null,
);

const tituloDialogoDia = computed(() => {
  if (emergenciaDelDia.value) return "Día bloqueado por emergencia";
  if (bloqueoDelDia.value) return "Quitar bloqueo";
  return "Bloquear día";
});

const onSeleccionarDia = (dia: DiaISO) => {
  diaSeleccionado.value = dia;
  nuevoTipo.value = "FERIADO";
  nuevoMotivo.value = "";
  dialogAbierto.value = true;

  if (bloqueosPorFecha.value.has(dia) || emergenciaBloqueoPorFecha.value.has(dia)) {
    limpiarImpactoBloqueo();
  } else {
    void consultarImpactoBloqueo(dia);
  }
};

const onTipoBloqueo = (valor: unknown) => {
  if (typeof valor === "string") nuevoTipo.value = valor as TipoBloqueoAgenda;
};

const confirmarCrear = async () => {
  if (!diaSeleccionado.value) return;
  const ok = await crearBloqueo({
    fecha: diaSeleccionado.value,
    tipo: nuevoTipo.value,
    motivo: nuevoMotivo.value.trim() || undefined,
  });
  if (ok) dialogAbierto.value = false;
};

const confirmarEliminar = async () => {
  if (!bloqueoDelDia.value) return;
  const ok = await eliminarBloqueo(bloqueoDelDia.value);
  if (ok) dialogAbierto.value = false;
};

const solicitarEliminarDesdeLista = (bloqueo: BloqueoDto) => {
  onSeleccionarDia(bloqueo.fecha);
};

onMounted(() => {
  void Promise.all([cargarTodo(), cargarEmergencias()]);
});
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6 p-6">
    <!-- Encabezado y acción de emergencia -->
    <header class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 class="text-foreground flex items-center gap-2 text-2xl font-bold">
          <CalendarClock class="size-6 shrink-0" aria-hidden="true" />
          Agenda y disponibilidad
        </h1>
        <p class="text-muted-foreground mt-1 text-sm">
          Consulta tus días bloqueados, gestiona emergencias activas y ajusta la capacidad del
          taller.
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        class="shrink-0 gap-2 self-start"
        :disabled="creandoEmergencia"
        @click="abrirDialogoEmergencia"
      >
        <AlertTriangle class="text-destructive size-4" aria-hidden="true" />
        Registrar emergencia
      </Button>
    </header>

    <!-- Puente inmediato tras crear una emergencia -->
    <div
      v-if="ultimaEmergenciaCreada"
      role="status"
      aria-live="polite"
      class="border-warning-border bg-warning text-warning-foreground flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="min-w-0 space-y-0.5">
        <p class="text-sm font-semibold">
          Emergencia registrada ({{ formatDiaISO(ultimaEmergenciaCreada.desde) }} —
          {{ formatDiaISO(ultimaEmergenciaCreada.hasta) }})
        </p>
        <p class="text-xs">
          Revisa los pedidos afectados en este rango para contactar a los clientes y coordinar la
          resolución.
        </p>
      </div>
      <div class="flex shrink-0 items-center gap-2">
        <Button as-child size="sm">
          <RouterLink
            :to="{ name: 'admin-agenda-emergencia', params: { id: ultimaEmergenciaCreada.id } }"
          >
            Gestionar afectados
          </RouterLink>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          class="size-9"
          aria-label="Cerrar aviso de emergencia creada"
          @click="ultimaEmergenciaCreada = null"
        >
          <X class="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>

    <!-- 1. Superficie principal: Calendario y días bloqueados -->
    <section class="border-border bg-card rounded-xl border p-6">
      <div class="mb-4 space-y-1">
        <h2 class="text-foreground text-lg font-semibold">Calendario y días bloqueados</h2>
        <p class="text-muted-foreground text-sm">
          Haz clic en un día para bloquearlo manualmente (feriado, descanso o jornada llena) o
          quitar un bloqueo existente. Para imprevistos que afecten entregas ya acordadas, usa
          <span class="text-foreground font-medium">Registrar emergencia</span>.
        </p>
      </div>

      <div
        v-if="errorBloqueos"
        role="alert"
        class="border-destructive/30 bg-destructive/10 text-destructive mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
      >
        <span>No se pudieron cargar los días bloqueados: {{ errorBloqueos }}</span>
        <Button type="button" variant="outline" size="sm" @click="cargarBloqueos">
          Reintentar
        </Button>
      </div>

      <div class="flex flex-col gap-8 lg:flex-row">
        <DisponibilidadCalendar
          v-model:mes-visible="mesVisible"
          :fecha-seleccionada="diaSeleccionado"
          :dias-resaltados="diasBloqueados"
          :cargando="cargandoBloqueos"
          @update:fecha-seleccionada="onSeleccionarDia"
        />

        <div class="min-w-0 flex-1 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-foreground text-sm font-semibold">Bloqueos registrados</h3>
            <div
              v-if="bloqueosParaLista.length > 0"
              role="group"
              aria-label="Filtrar bloqueos por origen"
              class="border-border bg-muted/40 inline-flex rounded-lg border p-0.5 text-xs"
            >
              <button
                v-for="opcion in [
                  { valor: 'TODOS', etiqueta: 'Todos' },
                  { valor: 'MANUAL', etiqueta: 'Manuales' },
                  { valor: 'EMERGENCIA', etiqueta: 'Emergencias' },
                ] as const"
                :key="opcion.valor"
                type="button"
                :aria-pressed="filtroBloqueos === opcion.valor"
                :class="[
                  'rounded-md px-2.5 py-1 font-medium transition-colors',
                  filtroBloqueos === opcion.valor
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                ]"
                @click="filtroBloqueos = opcion.valor"
              >
                {{ opcion.etiqueta }}
              </button>
            </div>
          </div>

          <p v-if="cargandoBloqueos" class="text-muted-foreground text-sm" role="status">
            Cargando bloqueos...
          </p>
          <p v-else-if="bloqueosParaLista.length === 0" class="text-muted-foreground text-sm">
            No hay días bloqueados.
          </p>
          <p v-else-if="bloqueosFiltrados.length === 0" class="text-muted-foreground text-sm">
            No hay bloqueos que coincidan con este filtro.
          </p>
          <ul v-else class="divide-border divide-y">
            <li
              v-for="bloqueo in bloqueosFiltrados"
              :key="`${bloqueo.origen}-${bloqueo.id}`"
              class="flex items-center justify-between gap-3 py-2.5"
            >
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="text-foreground truncate text-sm font-medium capitalize">
                    {{ formatDiaISO(bloqueo.fecha) }}
                  </p>
                  <span
                    :class="[
                      'rounded-full px-2 py-0.5 text-xs font-medium',
                      bloqueo.origen === 'MANUAL'
                        ? 'bg-secondary text-secondary-foreground'
                        : 'border-destructive/30 bg-destructive/15 text-destructive border',
                    ]"
                  >
                    {{ bloqueo.origen === "MANUAL" ? "Bloqueo manual" : "Emergencia" }}
                  </span>
                </div>
                <p class="text-muted-foreground mt-0.5 text-xs">
                  {{
                    bloqueo.tipo === "EMERGENCIA" ? "Emergencia" : TIPO_BLOQUEO_LABELS[bloqueo.tipo]
                  }}
                  <RouterLink
                    v-if="bloqueo.emergencia_id"
                    :to="{ name: 'admin-agenda-emergencia', params: { id: bloqueo.emergencia_id } }"
                    class="text-foreground ml-1 font-medium underline underline-offset-2"
                  >
                    Ver detalle
                  </RouterLink>
                  <span v-if="bloqueo.motivo"> — {{ bloqueo.motivo }}</span>
                </p>
              </div>
              <Button
                v-if="bloqueo.eliminable_individualmente"
                variant="ghost"
                size="icon"
                class="size-11 shrink-0 sm:size-9"
                :disabled="guardandoBloqueo"
                :aria-label="`Quitar bloqueo del ${formatDiaISO(bloqueo.fecha)}`"
                @click="solicitarEliminarDesdeLista(bloqueo)"
              >
                <Trash2 class="text-destructive size-4" aria-hidden="true" />
              </Button>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <!-- 2. Emergencias registradas -->
    <section class="border-border bg-card rounded-xl border p-6">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-foreground text-lg font-semibold">Emergencias registradas</h2>
            <span
              v-if="emergenciasActivasCount > 0"
              class="border-destructive/30 bg-destructive/15 text-destructive rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums"
            >
              {{ emergenciasActivasCount }}
              {{ emergenciasActivasCount === 1 ? "activa" : "activas" }}
            </span>
          </div>
          <p class="text-muted-foreground mt-1 text-sm">
            Las emergencias activas aparecen primero con sus pendientes visibles para agilizar el
            contacto con clientes.
          </p>
        </div>

        <div class="space-y-1.5 sm:min-w-52">
          <Label for="emergencias-filtro">Filtrar emergencias</Label>
          <Select :model-value="filtroEmergencias" @update:model-value="onFiltroEmergencias">
            <SelectTrigger id="emergencias-filtro" class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="TODAS">Todas (activas primero)</SelectItem>
              <SelectItem value="ACTIVAS">Solo activas</SelectItem>
              <SelectItem value="RETIRADAS">Solo retiradas</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div class="mt-5">
        <p v-if="cargandoEmergencias" class="text-muted-foreground text-sm" role="status">
          Cargando emergencias...
        </p>
        <p v-else-if="emergencias.length === 0" class="text-muted-foreground text-sm">
          No hay emergencias registradas.
        </p>
        <template v-else>
          <ul v-if="emergenciasVisibles.length > 0" class="divide-border divide-y">
            <li
              v-for="emergencia in emergenciasVisibles"
              :key="emergencia.id"
              class="py-4 first:pt-0 last:pb-0"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="min-w-0 space-y-1">
                  <RouterLink
                    :to="{ name: 'admin-agenda-emergencia', params: { id: emergencia.id } }"
                    class="text-foreground text-sm font-medium capitalize hover:underline"
                  >
                    {{ formatearRangoEmergencia(emergencia) }}
                  </RouterLink>
                  <!-- Contadores operativos visibles sin abrir el acordeón -->
                  <div class="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
                    <span>
                      Afectados:
                      <strong class="text-foreground font-semibold">
                        {{ emergencia.total_afectados }}
                      </strong>
                    </span>
                    <span>
                      Por contactar:
                      <strong
                        :class="[
                          'font-semibold',
                          emergencia.activo && emergencia.pendientes_contacto > 0
                            ? 'text-destructive'
                            : 'text-foreground',
                        ]"
                      >
                        {{ emergencia.pendientes_contacto }}
                      </strong>
                    </span>
                    <span>
                      Por resolver:
                      <strong
                        :class="[
                          'font-semibold',
                          emergencia.activo && emergencia.pendientes_resolucion > 0
                            ? 'text-warning-foreground'
                            : 'text-foreground',
                        ]"
                      >
                        {{ emergencia.pendientes_resolucion }}
                      </strong>
                    </span>
                  </div>
                </div>

                <div class="flex items-center gap-2">
                  <span
                    :class="[
                      'rounded-full border px-2.5 py-0.5 text-xs font-medium',
                      emergencia.activo
                        ? 'border-destructive/30 bg-destructive/15 text-destructive'
                        : 'border-border bg-muted text-muted-foreground',
                    ]"
                  >
                    {{ emergencia.activo ? "Activa" : "Retirada" }}
                  </span>
                  <button
                    type="button"
                    class="text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring flex size-11 items-center justify-center rounded-md transition focus-visible:outline-none focus-visible:ring-2 sm:size-9"
                    :aria-expanded="emergenciaEstaExpandida(emergencia.id)"
                    :aria-controls="`emergencia-detalle-${emergencia.id}`"
                    :aria-label="
                      emergenciaEstaExpandida(emergencia.id)
                        ? `Ocultar detalles de ${formatearRangoEmergencia(emergencia)}`
                        : `Mostrar detalles de ${formatearRangoEmergencia(emergencia)}`
                    "
                    @click="alternarEmergencia(emergencia.id)"
                  >
                    <ChevronDown
                      :class="[
                        'size-4 transition-transform',
                        emergenciaEstaExpandida(emergencia.id) ? 'rotate-180' : '',
                      ]"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              <div
                v-if="emergenciaEstaExpandida(emergencia.id)"
                :id="`emergencia-detalle-${emergencia.id}`"
                class="bg-muted/50 border-border mt-3 space-y-3 rounded-lg border p-3.5"
              >
                <p v-if="emergencia.motivo" class="text-muted-foreground text-sm">
                  <span class="text-foreground font-medium">Motivo:</span> {{ emergencia.motivo }}
                </p>
                <dl class="grid grid-cols-1 gap-2 text-xs tabular-nums sm:grid-cols-3">
                  <div>
                    <dt class="text-muted-foreground">Total afectados</dt>
                    <dd class="text-foreground font-semibold">{{ emergencia.total_afectados }}</dd>
                  </div>
                  <div>
                    <dt class="text-muted-foreground">Pendientes de contacto</dt>
                    <dd class="text-foreground font-semibold">
                      {{ emergencia.pendientes_contacto }}
                    </dd>
                  </div>
                  <div>
                    <dt class="text-muted-foreground">Pendientes de resolución</dt>
                    <dd class="text-foreground font-semibold">
                      {{ emergencia.pendientes_resolucion }}
                    </dd>
                  </div>
                </dl>
                <RouterLink
                  :to="{ name: 'admin-agenda-emergencia', params: { id: emergencia.id } }"
                  class="text-foreground inline-block text-sm font-medium underline underline-offset-2"
                >
                  Ver detalle de la emergencia
                </RouterLink>
              </div>
            </li>
          </ul>
          <p v-else class="text-muted-foreground text-sm">
            No hay emergencias que coincidan con el filtro seleccionado.
          </p>
        </template>
      </div>
    </section>

    <!-- 3. Configuración (tarea infrecuente, al final) -->
    <section class="border-border bg-card rounded-xl border p-6">
      <div class="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 class="text-foreground text-lg font-semibold">Configuración de agenda</h2>
          <p class="text-muted-foreground mt-0.5 text-sm">
            Define la jornada diaria del taller y el tiempo mínimo de anticipación para nuevos
            pedidos.
          </p>
        </div>
        <span
          v-if="config"
          :class="[
            'rounded-full border px-2.5 py-0.5 text-xs font-medium',
            config.activo
              ? 'border-success-border bg-success text-success-foreground'
              : 'border-border bg-muted text-muted-foreground',
          ]"
        >
          {{ config.activo ? "Recibiendo pedidos" : "Agenda pausada" }}
        </span>
      </div>

      <div
        v-if="errorConfig"
        role="alert"
        class="border-destructive/30 bg-destructive/10 text-destructive mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
      >
        <span>No se pudo cargar la configuración: {{ errorConfig }}</span>
        <Button type="button" variant="outline" size="sm" @click="cargarConfig">Reintentar</Button>
      </div>

      <div v-if="cargandoConfig" class="text-muted-foreground py-4 text-sm" role="status">
        Cargando configuración...
      </div>

      <template v-else>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div class="space-y-1.5">
            <div class="flex items-baseline justify-between gap-2">
              <Label for="capacidad">Capacidad diaria (minutos)</Label>
              <span
                v-if="equivalenciaHoras"
                class="text-muted-foreground text-xs font-medium tabular-nums"
              >
                = {{ equivalenciaHoras }}
              </span>
            </div>
            <Input
              id="capacidad"
              v-model.number="form.capacidad_minutos_dia"
              type="number"
              min="1"
            />
            <p class="text-muted-foreground text-xs">
              Minutos de trabajo disponibles por día para calcular cuántos encargos caben en tu
              jornada.
            </p>
          </div>

          <div class="space-y-1.5">
            <div class="flex items-baseline justify-between gap-2">
              <Label for="anticipacion">
                {{
                  unidadAnticipacion === "HORAS"
                    ? "Anticipación mínima por pedido (horas)"
                    : "Anticipación mínima por pedido (días)"
                }}
              </Label>
              <span class="text-muted-foreground text-xs font-medium tabular-nums">
                = {{ resumenAnticipacion }}
              </span>
            </div>
            <div class="flex items-center gap-2">
              <Input
                id="anticipacion"
                v-model.number="valorAnticipacionInput"
                type="number"
                :min="unidadAnticipacion === 'HORAS' ? MIN_HORAS_ANTICIPACION : 1"
                class="min-w-0 flex-1"
              />
              <div
                role="group"
                aria-label="Unidad de anticipación mínima"
                class="border-border bg-muted/40 inline-flex shrink-0 rounded-lg border p-0.5 text-xs"
              >
                <button
                  type="button"
                  :aria-pressed="unidadAnticipacion === 'HORAS'"
                  :class="[
                    'rounded-md px-2.5 py-1.5 font-medium transition-colors',
                    unidadAnticipacion === 'HORAS'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  ]"
                  @click="cambiarUnidadAnticipacion('HORAS')"
                >
                  Horas
                </button>
                <button
                  type="button"
                  :aria-pressed="unidadAnticipacion === 'DIAS'"
                  :class="[
                    'rounded-md px-2.5 py-1.5 font-medium transition-colors',
                    unidadAnticipacion === 'DIAS'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  ]"
                  @click="cambiarUnidadAnticipacion('DIAS')"
                >
                  Días
                </button>
              </div>
            </div>
            <p class="text-muted-foreground text-xs">
              Mínimo {{ MIN_HORAS_ANTICIPACION }} horas (mismo día) para trabajos sencillos como
              stickers; valores mayores a {{ MIN_HORAS_ANTICIPACION }} horas se muestran en días.
            </p>
          </div>
        </div>

        <div class="mt-4 flex flex-wrap items-center gap-3">
          <Button
            :disabled="guardandoConfig || cargandoConfig || !configModificada"
            @click="guardarConfig"
          >
            {{ guardandoConfig ? "Guardando..." : "Guardar configuración" }}
          </Button>
          <Button
            v-if="config && configModificada"
            type="button"
            variant="ghost"
            :disabled="guardandoConfig"
            @click="descartarCambiosConfig"
          >
            Descartar cambios
          </Button>
          <span v-if="config?.updated_at" class="text-muted-foreground text-xs">
            Actualizada: {{ formatDate(config.updated_at) }}
          </span>
        </div>
      </template>
    </section>

    <!-- Diálogo crear emergencia (revelación progresiva + guardrail) -->
    <Dialog v-model:open="dialogEmergenciaAbierto">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar bloqueo de emergencia</DialogTitle>
          <DialogDescription>
            Bloquea un rango de fechas ante un imprevisto para pausar nuevas reservas y dar
            seguimiento a los pedidos afectados.
          </DialogDescription>
        </DialogHeader>

        <form
          id="form-emergencia"
          class="space-y-4"
          novalidate
          :aria-describedby="mensajeErrorEmergencia ? 'emergencia-error' : undefined"
          @submit.prevent="crearEmergenciaDesdeFormulario"
        >
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div class="space-y-1.5">
              <Label for="emergencia-desde">Desde</Label>
              <Input
                id="emergencia-desde"
                v-model="formularioEmergencia.desde"
                type="date"
                :min="hoyISO"
                required
              />
            </div>

            <div class="space-y-1.5">
              <Label for="emergencia-hasta">Hasta</Label>
              <Input
                id="emergencia-hasta"
                v-model="formularioEmergencia.hasta"
                type="date"
                :min="formularioEmergencia.desde || hoyISO"
                required
              />
            </div>
          </div>

          <div class="space-y-1.5">
            <div class="flex items-baseline justify-between gap-2">
              <Label for="emergencia-motivo">Motivo (opcional)</Label>
              <span class="text-muted-foreground text-xs tabular-nums">
                {{ (formularioEmergencia.motivo ?? "").length }} / 200
              </span>
            </div>
            <Textarea
              id="emergencia-motivo"
              v-model="formularioEmergencia.motivo"
              placeholder="Ej. Corte de energía, imprevisto familiar, falta de insumos..."
              maxlength="200"
            />
          </div>

          <div
            class="border-warning-border bg-warning text-warning-foreground rounded-lg border p-3 text-xs"
            role="note"
          >
            Al confirmar, se bloquearán todos los días del rango y los pedidos con entrega acordada
            quedarán listados en el detalle de la emergencia para que puedas contactar a cada
            cliente.
          </div>

          <p
            v-if="mensajeErrorEmergencia"
            id="emergencia-error"
            class="text-destructive text-sm"
            role="alert"
            aria-live="polite"
          >
            {{ mensajeErrorEmergencia }}
          </p>
        </form>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            :disabled="creandoEmergencia"
            @click="dialogEmergenciaAbierto = false"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="form-emergencia"
            variant="destructive"
            :disabled="creandoEmergencia || cargandoEmergencias"
          >
            {{ creandoEmergencia ? "Registrando emergencia..." : "Confirmar emergencia" }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- Diálogo crear/eliminar bloqueo o inspeccionar día de emergencia -->
    <Dialog v-model:open="dialogAbierto">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{{ tituloDialogoDia }}</DialogTitle>
          <DialogDescription v-if="diaSeleccionado" class="capitalize">
            {{ formatDiaISO(diaSeleccionado) }}
          </DialogDescription>
        </DialogHeader>

        <!-- El día pertenece a una emergencia -> estado informativo con enlace -->
        <div v-if="emergenciaDelDia" class="space-y-3">
          <p class="text-foreground text-sm">
            Este día forma parte de un <strong>bloqueo de emergencia</strong>
            <span v-if="emergenciaDelDia.motivo"> ({{ emergenciaDelDia.motivo }})</span>.
          </p>
          <p class="text-muted-foreground text-sm">
            Los días de emergencia no se eliminan de forma individual. Para liberarlo o gestionar
            los pedidos afectados, abre el detalle de la emergencia.
          </p>
        </div>

        <!-- El día tiene bloqueo manual -> confirmar eliminación -->
        <div v-else-if="bloqueoDelDia" class="space-y-2">
          <p class="text-foreground text-sm">
            Este día está bloqueado como
            <strong>{{ TIPO_BLOQUEO_LABELS[bloqueoDelDia.tipo] }}</strong>
            <span v-if="bloqueoDelDia.motivo"> ({{ bloqueoDelDia.motivo }})</span>.
          </p>
          <p class="text-muted-foreground text-sm">
            Al quitarlo, el día volverá a estar disponible para recibir pedidos.
          </p>
        </div>

        <!-- El día está libre -> formulario para bloqueo manual -->
        <div v-else class="space-y-4">
          <div class="space-y-1.5">
            <Label for="bloqueo-tipo">Tipo de bloqueo</Label>
            <Select :model-value="nuevoTipo" @update:model-value="onTipoBloqueo">
              <SelectTrigger id="bloqueo-tipo" class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="tipo in TIPOS" :key="tipo" :value="tipo">
                  {{ TIPO_BLOQUEO_LABELS[tipo] }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="space-y-1.5">
            <div class="flex items-baseline justify-between gap-2">
              <Label for="bloqueo-motivo">Motivo (opcional)</Label>
              <span class="text-muted-foreground text-xs tabular-nums">
                {{ nuevoMotivo.length }} / 200
              </span>
            </div>
            <Textarea
              id="bloqueo-motivo"
              v-model="nuevoMotivo"
              placeholder="Ej. Navidad, viaje, día completo..."
              maxlength="200"
            />
          </div>

          <p
            v-if="cargandoImpactoBloqueo"
            class="text-muted-foreground text-xs"
            aria-live="polite"
          >
            Revisando pedidos para esta fecha...
          </p>
          <p
            v-else-if="errorImpactoBloqueo"
            class="text-destructive text-xs"
            role="alert"
            aria-live="polite"
          >
            No se pudo verificar si hay clientes afectados: {{ errorImpactoBloqueo }}
          </p>
          <div
            v-else-if="impactoBloqueo && impactoBloqueo.clientes_unicos_afectados > 0"
            class="border-warning-border bg-warning text-warning-foreground rounded-lg border p-3"
            role="status"
            aria-live="polite"
          >
            <p class="text-sm font-medium">
              Este bloqueo afectaría a
              {{ impactoBloqueo.clientes_unicos_afectados }}
              {{ impactoBloqueo.clientes_unicos_afectados === 1 ? "cliente" : "clientes" }}.
            </p>
            <p class="mt-1 text-xs">
              Hay {{ impactoBloqueo.total_pedidos_afectados }}
              {{ impactoBloqueo.total_pedidos_afectados === 1 ? "pedido" : "pedidos" }} con entrega
              acordada para este día.
            </p>
          </div>
        </div>

        <DialogFooter>
          <template v-if="emergenciaDelDia">
            <Button type="button" variant="outline" @click="dialogAbierto = false">Cerrar</Button>
            <Button v-if="emergenciaDelDia.emergencia_id" as-child>
              <RouterLink
                :to="{
                  name: 'admin-agenda-emergencia',
                  params: { id: emergenciaDelDia.emergencia_id },
                }"
              >
                Ver detalle de la emergencia
              </RouterLink>
            </Button>
          </template>
          <template v-else>
            <Button variant="outline" :disabled="guardandoBloqueo" @click="dialogAbierto = false">
              Cancelar
            </Button>
            <Button
              v-if="bloqueoDelDia"
              variant="destructive"
              :disabled="guardandoBloqueo"
              @click="confirmarEliminar"
            >
              {{ guardandoBloqueo ? "Quitando..." : "Quitar bloqueo" }}
            </Button>
            <Button
              v-else
              :disabled="guardandoBloqueo || cargandoImpactoBloqueo"
              @click="confirmarCrear"
            >
              {{
                guardandoBloqueo
                  ? "Bloqueando..."
                  : cargandoImpactoBloqueo
                    ? "Revisando pedidos..."
                    : "Bloquear día"
              }}
            </Button>
          </template>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
