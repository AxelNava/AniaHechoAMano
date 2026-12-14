<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  FilePenLine,
  Inbox,
  Loader2,
  MapPin,
  MessageCircle,
  RefreshCw,
  Search,
  X,
} from "lucide-vue-next";
import { OrdersApi } from "@/services/orders/ordersApi";
import { configApi } from "@/services/config/configApi";
import { resolveProductImageUrl } from "@/services/products/productApi";
import { usePedidoAdminAcciones } from "@/composables/orders/usePedidoAdminAcciones";
import HistoryErrorState from "@/components/dashboard/HistoryErrorState.vue";
import { DisponibilidadCalendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  capitalizeFirst,
  formatCurrency,
  formatDate,
  formatDiaISO,
  getClienteNombre,
  getDiasParaEntrega,
  getEntregaTexto,
  getEstadoColor,
  getEstadoLabel,
} from "@/utils/orderDisplay";
import type {
  PedidoHistorialListItemDto,
  PedidoProductoDto,
  PedidoProductoImagenDto,
} from "@/types/orders/orderHistoryDto";
import type { ContactoConfigDto } from "@/types/config/contactoDto";

// Bandeja operativa de solicitudes entrantes que requieren acción manual del admin:
// modificaciones por cotizar (COTIZANDO) y pedidos fijos por confirmar
// (PENDIENTE_CONFIRMACION). Los pedidos fijos pueden confirmarse rápido in-situ
// con revalidación de agenda; las cotizaciones a medida se atienden en detalle.
const ESTADOS_BANDEJA = ["COTIZANDO", "PENDIENTE_CONFIRMACION"] as const;
const LIMITE_POR_ESTADO = 200;

type FiltroBandeja = "todas" | "COTIZANDO" | "PENDIENTE_CONFIRMACION";
type OrdenBandeja = "urgencia" | "antiguas" | "recientes";

const FILTROS_VALIDOS: ReadonlySet<string> = new Set([
  "todas",
  "COTIZANDO",
  "PENDIENTE_CONFIRMACION",
]);
const ORDENES_VALIDOS: ReadonlySet<string> = new Set(["urgencia", "antiguas", "recientes"]);

const route = useRoute();
const router = useRouter();
const ordersApi = new OrdersApi();

const parseFiltroQuery = (valor: unknown): FiltroBandeja =>
  typeof valor === "string" && FILTROS_VALIDOS.has(valor) ? (valor as FiltroBandeja) : "todas";

const parseOrdenQuery = (valor: unknown): OrdenBandeja =>
  typeof valor === "string" && ORDENES_VALIDOS.has(valor) ? (valor as OrdenBandeja) : "urgencia";

const loading = ref(true);
const refreshing = ref(false);
const error = ref("");
const refreshError = ref("");
const solicitudes = ref<PedidoHistorialListItemDto[]>([]);
const totalDisponible = ref(0);
const contactoConfig = ref<ContactoConfigDto | null>(null);

const filtroActivo = ref<FiltroBandeja>(parseFiltroQuery(route?.query?.estado));
const ordenActivo = ref<OrdenBandeja>(parseOrdenQuery(route?.query?.orden));
const busqueda = ref(typeof route?.query?.q === "string" ? route.query.q : "");
const anuncioEstado = ref("");

const pedidoAConfirmar = ref<PedidoHistorialListItemDto | null>(null);

interface FotoLightbox {
  url: string;
  alt: string;
  referencia: string;
}
const fotoActiva = ref<FotoLightbox | null>(null);

const accionesConfirmar = usePedidoAdminAcciones(
  () => pedidoAConfirmar.value,
  (detalleActualizado) => {
    const referencia =
      detalleActualizado.referencia_publica ?? `#${detalleActualizado.id}`;
    solicitudes.value = solicitudes.value.filter((item) => item.id !== detalleActualizado.id);
    totalDisponible.value = Math.max(0, totalDisponible.value - 1);
    pedidoAConfirmar.value = null;
    anuncioEstado.value = `Solicitud ${referencia} confirmada y retirada de la bandeja.`;
  },
);

const abrirConfirmacionRapida = (pedido: PedidoHistorialListItemDto) => {
  pedidoAConfirmar.value = pedido;
  accionesConfirmar.abrirConfirmar();
};

const cerrarConfirmacionRapida = () => {
  accionesConfirmar.cerrar();
  pedidoAConfirmar.value = null;
};

const diaNoDisponible = computed(
  () =>
    Boolean(accionesConfirmar.disponibilidad.evaluacion.value) &&
    !accionesConfirmar.disponibilidad.evaluacion.value?.disponible,
);

const motivosNoDisponible = computed(
  () => accionesConfirmar.disponibilidad.evaluacion.value?.motivos ?? [],
);

const sugerenciasDisponibles = computed(
  () => accionesConfirmar.disponibilidad.evaluacion.value?.sugerencias ?? [],
);

const puedeEnviarConfirmar = computed(
  () =>
    !accionesConfirmar.guardando.value &&
    !accionesConfirmar.disponibilidad.cargandoMes.value &&
    !accionesConfirmar.disponibilidad.evaluando.value &&
    !diaNoDisponible.value,
);

const seleccionarSugerencia = (dia: string) => {
  accionesConfirmar.fechaElegida.value = dia;
  accionesConfirmar.disponibilidad.mesVisible.value = dia.slice(0, 7);
};

const abrirFotoLightbox = (
  pedido: PedidoHistorialListItemDto,
  img: PedidoProductoImagenDto,
  idx: number,
) => {
  fotoActiva.value = {
    url: resolveProductImageUrl(img.url),
    alt: img.alt ?? `Referencia ${idx + 1} de la modificación`,
    referencia: referenciaPedido(pedido),
  };
};

const loadData = async () => {
  const respuestas = await Promise.all(
    ESTADOS_BANDEJA.map((estado) => ordersApi.getAllOrders({ estado, limit: LIMITE_POR_ESTADO })),
  );
  solicitudes.value = respuestas.flatMap((r) => r.data);
  totalDisponible.value = respuestas.reduce(
    (acc, r) => acc + Math.max(r.meta.total, r.data.length),
    0,
  );
};

const fetchSolicitudes = async (esRefresco = false) => {
  const tieneDatosPrevios = solicitudes.value.length > 0;
  const flag = esRefresco ? refreshing : loading;
  flag.value = true;

  if (esRefresco && tieneDatosPrevios) {
    refreshError.value = "";
  } else {
    error.value = "";
    refreshError.value = "";
  }

  try {
    await loadData();
    anuncioEstado.value = `${solicitudes.value.length} ${
      solicitudes.value.length === 1 ? "solicitud pendiente" : "solicitudes pendientes"
    }.`;
  } catch {
    if (esRefresco && tieneDatosPrevios) {
      refreshError.value =
        "No pudimos actualizar las solicitudes. Mostrando los datos cargados anteriormente.";
    } else {
      error.value =
        "No pudimos obtener las solicitudes pendientes. Revisa tu conexión e inténtalo de nuevo.";
    }
  } finally {
    flag.value = false;
  }
};

const conteos = computed(() => {
  let porCotizar = 0;
  let porConfirmar = 0;
  for (const pedido of solicitudes.value) {
    if (pedido.estado === "COTIZANDO") porCotizar += 1;
    else if (pedido.estado === "PENDIENTE_CONFIRMACION") porConfirmar += 1;
  }
  return {
    todas: solicitudes.value.length,
    porCotizar,
    porConfirmar,
  };
});

const hayTruncamiento = computed(() => totalDisponible.value > solicitudes.value.length);

const FILTROS_OPCIONES = computed<Array<{ id: FiltroBandeja; label: string; count: number }>>(
  () => [
    { id: "todas", label: "Todas", count: conteos.value.todas },
    { id: "COTIZANDO", label: "Por cotizar", count: conteos.value.porCotizar },
    { id: "PENDIENTE_CONFIRMACION", label: "Por confirmar", count: conteos.value.porConfirmar },
  ],
);

const ORDEN_OPCIONES: Array<{ value: OrdenBandeja; label: string }> = [
  { value: "urgencia", label: "Fecha pedida más próxima" },
  { value: "antiguas", label: "Más antiguas primero" },
  { value: "recientes", label: "Más recientes primero" },
];

const compararPorUrgencia = (
  a: PedidoHistorialListItemDto,
  b: PedidoHistorialListItemDto,
): number => {
  const fa = a.fecha_entrega_solicitada?.slice(0, 10) ?? null;
  const fb = b.fecha_entrega_solicitada?.slice(0, 10) ?? null;
  if (fa && fb && fa !== fb) return fa < fb ? -1 : 1;
  if (fa && !fb) return -1;
  if (!fa && fb) return 1;
  return a.fecha_solicitud < b.fecha_solicitud ? -1 : a.fecha_solicitud > b.fecha_solicitud ? 1 : 0;
};

const coincideBusqueda = (pedido: PedidoHistorialListItemDto, termino: string): boolean => {
  if (!termino) return true;
  const q = termino.toLowerCase();
  if (referenciaPedido(pedido).toLowerCase().includes(q)) return true;
  if (getClienteNombre(pedido).toLowerCase().includes(q)) return true;
  if (pedido.entrega?.municipio?.toLowerCase().includes(q)) return true;
  return pedido.productos.some((linea) => linea.descripcion_cliente.toLowerCase().includes(q));
};

const solicitudesVisibles = computed(() => {
  const termino = busqueda.value.trim();
  const filtradas = solicitudes.value.filter((pedido) => {
    if (filtroActivo.value !== "todas" && pedido.estado !== filtroActivo.value) {
      return false;
    }
    return coincideBusqueda(pedido, termino);
  });

  if (ordenActivo.value === "urgencia") {
    return filtradas.sort(compararPorUrgencia);
  }
  if (ordenActivo.value === "antiguas") {
    return filtradas.sort((a, b) => (a.fecha_solicitud < b.fecha_solicitud ? -1 : 1));
  }
  return filtradas.sort((a, b) => (a.fecha_solicitud < b.fecha_solicitud ? 1 : -1));
});

const hayFiltrosActivos = computed(
  () => filtroActivo.value !== "todas" || busqueda.value.trim().length > 0,
);

const limpiarFiltros = () => {
  filtroActivo.value = "todas";
  busqueda.value = "";
};

const queryEstadoActual = computed<Record<string, string>>(() => {
  const query: Record<string, string> = {};
  if (filtroActivo.value !== "todas") query.estado = filtroActivo.value;
  if (ordenActivo.value !== "urgencia") query.orden = ordenActivo.value;
  if (busqueda.value.trim()) query.q = busqueda.value.trim();
  return query;
});

watch([filtroActivo, ordenActivo, busqueda], () => {
  if (!loading.value && !error.value) {
    const visibles = solicitudesVisibles.value.length;
    anuncioEstado.value = `Mostrando ${visibles} ${
      visibles === 1 ? "solicitud" : "solicitudes"
    } de ${solicitudes.value.length}.`;
  }
  if (router?.replace) {
    void router.replace({ query: queryEstadoActual.value });
  }
});

const referenciaPedido = (pedido: PedidoHistorialListItemDto): string =>
  pedido.referencia_publica ?? `#${pedido.id}`;

// Líneas con modificación (traen descripción del cliente + fotos de referencia).
const modificaciones = (pedido: PedidoHistorialListItemDto): PedidoProductoDto[] =>
  pedido.productos.filter((linea) => linea.es_modificacion);

// Líneas de catálogo fijo (se muestran siempre aunque el pedido sea mixto).
const lineasFijas = (pedido: PedidoHistorialListItemDto): PedidoProductoDto[] =>
  pedido.productos.filter((linea) => !linea.es_modificacion);

const fechaSolicitadaTexto = (pedido: PedidoHistorialListItemDto): string | null =>
  pedido.fecha_entrega_solicitada
    ? capitalizeFirst(formatDiaISO(pedido.fecha_entrega_solicitada.slice(0, 10)))
    : null;

const urgenciaEntrega = (
  pedido: PedidoHistorialListItemDto,
): { texto: string; classes: string } | null => {
  if (!pedido.fecha_entrega_solicitada) return null;
  const dias = getDiasParaEntrega(pedido.fecha_entrega_solicitada);
  const texto = `Pedida: ${getEntregaTexto(pedido.fecha_entrega_solicitada)}`;
  if (dias <= 0) {
    return {
      texto,
      classes:
        "bg-destructive/10 text-destructive ring-destructive/25 dark:bg-destructive/20 dark:text-destructive-foreground dark:ring-destructive/40",
    };
  }
  if (dias <= 3) {
    return {
      texto,
      classes: "bg-warning text-warning-foreground ring-warning-border",
    };
  }
  return {
    texto,
    classes: "bg-muted text-muted-foreground ring-border",
  };
};

// Enlace de contacto por Facebook con la referencia prellenada (misma fuente que
// la pantalla de confirmación pública: la config del backend).
const enlaceFacebook = (pedido: PedidoHistorialListItemDto): string => {
  const cfg = contactoConfig.value;
  if (!cfg) return "";
  const ref = referenciaPedido(pedido);
  if (cfg.messenger_url_template) {
    return cfg.messenger_url_template.replace("{ref}", encodeURIComponent(ref));
  }
  return cfg.facebook_page_url;
};

const hayContacto = computed(() => Boolean(contactoConfig.value));

const detalleRoute = (pedido: PedidoHistorialListItemDto) => ({
  name: "admin-order-detail",
  params: { pedidoId: pedido.id },
  query: {
    from: "solicitudes",
    ...queryEstadoActual.value,
  },
});

onMounted(async () => {
  // La configuración de contacto es auxiliar: un fallo suyo nunca bloquea la bandeja.
  const contactoPromise = configApi
    .getContacto()
    .then((cfg) => {
      contactoConfig.value = cfg;
    })
    .catch(() => {
      contactoConfig.value = null;
    });

  await Promise.all([contactoPromise, fetchSolicitudes()]);
});
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 py-6 sm:px-6">
    <div class="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="flex items-center gap-2 text-2xl font-bold text-foreground">
          <Inbox class="size-6 text-brand-ink" aria-hidden="true" />
          Solicitudes
        </h1>
        <p class="mt-1 text-sm text-muted-foreground">
          Modificaciones por cotizar y pedidos fijos por confirmar.
        </p>
      </div>

      <Button
        v-if="!error"
        type="button"
        variant="outline"
        :disabled="refreshing || loading"
        class="min-h-11 border-brand-border bg-card text-brand-ink hover:bg-brand-surface sm:min-h-10"
        @click="fetchSolicitudes(true)"
      >
        <RefreshCw
          class="size-4 motion-reduce:animate-none"
          :class="{ 'animate-spin': refreshing }"
          aria-hidden="true"
        />
        {{ refreshing ? "Actualizando..." : "Actualizar" }}
      </Button>
    </div>

    <!-- Región viva para anunciar cambios de carga, filtrado, búsqueda y confirmación -->
    <p class="sr-only" role="status" aria-live="polite">
      {{ anuncioEstado }}
    </p>

    <!-- Aviso no destructivo cuando falla un refresco teniendo solicitudes en pantalla -->
    <div
      v-if="refreshError && solicitudes.length > 0"
      role="alert"
      class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive dark:text-destructive-foreground"
    >
      <div class="flex items-center gap-2">
        <AlertCircle class="size-4 shrink-0" aria-hidden="true" />
        <span>{{ refreshError }}</span>
      </div>
      <div class="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          :disabled="refreshing"
          class="min-h-11 border-destructive/40 bg-card text-destructive hover:bg-destructive/10 dark:text-destructive-foreground sm:min-h-9"
          @click="fetchSolicitudes(true)"
        >
          Reintentar
        </Button>
        <button
          type="button"
          aria-label="Cerrar aviso"
          class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-current opacity-80 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9 sm:min-w-9"
          @click="refreshError = ''"
        >
          <X class="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>

    <!-- Aviso si el backend reporta más registros que el límite cargado -->
    <div
      v-if="!loading && !error && hayTruncamiento"
      role="status"
      class="mb-4 rounded-lg border border-warning-border bg-warning px-4 py-2.5 text-xs text-warning-foreground"
    >
      Mostrando {{ solicitudes.length }} de {{ totalDisponible }} solicitudes pendientes. Atiende
      las más urgentes y actualiza para ver el resto.
    </div>

    <!-- Barra de triaje: búsqueda rápida + filtro por tipo de decisión + orden por urgencia -->
    <div
      v-if="!loading && !error && solicitudes.length > 0"
      class="mb-6 space-y-3 rounded-lg border border-border bg-card p-3.5"
    >
      <div class="flex flex-wrap items-center gap-3">
        <div class="relative min-w-[220px] flex-1">
          <label for="solicitudes-busqueda" class="sr-only">
            Buscar por referencia, cliente o descripción
          </label>
          <Search
            class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            id="solicitudes-busqueda"
            v-model="busqueda"
            type="search"
            placeholder="Buscar por referencia, cliente o descripción…"
            class="min-h-11 w-full rounded-md border border-input bg-background py-2 pl-9 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-10"
          />
          <button
            v-if="busqueda"
            type="button"
            aria-label="Limpiar búsqueda"
            class="absolute right-1.5 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            @click="busqueda = ''"
          >
            <X class="size-4" aria-hidden="true" />
          </button>
        </div>

        <div class="flex items-center gap-2">
          <label for="solicitudes-orden" class="text-xs font-medium text-muted-foreground">
            Ordenar por
          </label>
          <select
            id="solicitudes-orden"
            v-model="ordenActivo"
            class="min-h-11 rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-10"
          >
            <option v-for="opcion in ORDEN_OPCIONES" :key="opcion.value" :value="opcion.value">
              {{ opcion.label }}
            </option>
          </select>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar solicitudes">
        <button
          v-for="opcion in FILTROS_OPCIONES"
          :key="opcion.id"
          type="button"
          :aria-pressed="filtroActivo === opcion.id"
          :class="[
            'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-10',
            filtroActivo === opcion.id
              ? 'bg-brand-cta text-brand-cta-foreground'
              : 'border border-border bg-background text-foreground hover:bg-muted',
          ]"
          @click="filtroActivo = opcion.id"
        >
          <span>{{ opcion.label }}</span>
          <span
            :class="[
              'rounded-full px-1.5 py-0.5 text-xs tabular-nums',
              filtroActivo === opcion.id
                ? 'bg-brand-cta-foreground/20 text-brand-cta-foreground'
                : 'bg-muted text-muted-foreground',
            ]"
          >
            {{ opcion.count }}
          </span>
        </button>
      </div>
    </div>

    <!-- Estado de carga: skeletons con geometría equivalente -->
    <div v-if="loading" aria-busy="true" class="space-y-4">
      <span class="sr-only">Cargando solicitudes...</span>
      <div
        v-for="idx in 3"
        :key="idx"
        class="rounded-xl border border-border bg-card p-5"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="space-y-2">
            <div class="flex items-center gap-2">
              <div class="h-4 w-28 animate-pulse rounded bg-muted motion-reduce:animate-none" />
              <div class="h-5 w-24 animate-pulse rounded-full bg-muted motion-reduce:animate-none" />
            </div>
            <div class="h-4 w-44 animate-pulse rounded bg-muted motion-reduce:animate-none" />
          </div>
          <div class="space-y-1.5">
            <div class="h-3.5 w-32 animate-pulse rounded bg-muted motion-reduce:animate-none" />
            <div class="h-3.5 w-40 animate-pulse rounded bg-muted motion-reduce:animate-none" />
          </div>
        </div>
        <div class="mt-4 h-14 w-full animate-pulse rounded-md bg-muted/70 motion-reduce:animate-none" />
        <div class="mt-4 flex gap-2">
          <div class="h-10 w-36 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
          <div class="h-10 w-44 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
        </div>
      </div>
    </div>

    <!-- Estado de error inicial -->
    <HistoryErrorState
      v-else-if="error"
      title="No pudimos cargar las solicitudes"
      :message="error"
      :retrying="refreshing"
      @retry="fetchSolicitudes(true)"
    />

    <!-- Estado vacío global (Peak-End tranquilizador con siguientes pasos) -->
    <div
      v-else-if="solicitudes.length === 0"
      class="rounded-xl border border-border bg-card px-6 py-12 text-center"
    >
      <div
        class="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-brand-surface text-brand-ink"
      >
        <CheckCircle2 class="size-7" aria-hidden="true" />
      </div>
      <h2 class="text-lg font-semibold text-foreground">Todo al día</h2>
      <p class="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        No tienes solicitudes por cotizar ni pedidos fijos pendientes de confirmación.
      </p>
      <div class="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Button
          as-child
          class="min-h-11 bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta-hover sm:min-h-10"
        >
          <RouterLink :to="{ name: 'admin-agenda' }">
            <Calendar class="size-4" aria-hidden="true" />
            Ver agenda
          </RouterLink>
        </Button>
        <Button as-child variant="outline" class="min-h-11 sm:min-h-10">
          <RouterLink :to="{ name: 'admin-orders' }">
            <ClipboardList class="size-4" aria-hidden="true" />
            Ir al historial de pedidos
          </RouterLink>
        </Button>
      </div>
    </div>

    <!-- Estado vacío para filtro o búsqueda activa -->
    <div
      v-else-if="solicitudesVisibles.length === 0"
      class="rounded-xl border border-border bg-card px-6 py-10 text-center"
    >
      <h2 class="text-base font-semibold text-foreground">
        No hay solicitudes que coincidan
      </h2>
      <p class="mt-1 text-sm text-muted-foreground">
        Tienes {{ solicitudes.length }}
        {{ solicitudes.length === 1 ? "solicitud pendiente" : "solicitudes pendientes" }} en total.
      </p>
      <Button
        v-if="hayFiltrosActivos"
        type="button"
        variant="outline"
        class="mt-4 min-h-11 sm:min-h-10"
        @click="limpiarFiltros"
      >
        Mostrar todas las solicitudes
      </Button>
    </div>

    <!-- Lista de solicitudes -->
    <div v-else class="space-y-4">
      <article
        v-for="pedido in solicitudesVisibles"
        :key="pedido.id"
        class="rounded-xl border border-border bg-card p-5"
      >
        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-base font-semibold text-foreground">
                <span class="font-mono text-sm font-bold text-brand-ink">
                  {{ referenciaPedido(pedido) }}
                </span>
                <span class="mx-1.5 text-muted-foreground" aria-hidden="true">·</span>
                <span>{{ getClienteNombre(pedido) }}</span>
              </h2>
              <span
                :class="[
                  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1',
                  getEstadoColor(pedido.estado),
                ]"
              >
                <FilePenLine
                  v-if="pedido.estado === 'COTIZANDO'"
                  class="size-3"
                  aria-hidden="true"
                />
                <Clock v-else class="size-3" aria-hidden="true" />
                {{ getEstadoLabel(pedido.estado) }}
              </span>
              <span
                v-if="urgenciaEntrega(pedido)"
                :class="[
                  'rounded-full px-2.5 py-0.5 text-xs font-medium ring-1',
                  urgenciaEntrega(pedido)!.classes,
                ]"
              >
                {{ urgenciaEntrega(pedido)!.texto }}
              </span>
            </div>

            <!-- Metadatos rápidos de viabilidad (total y municipio cuando existan) -->
            <div
              v-if="pedido.precio_final_total !== null || pedido.entrega?.municipio"
              class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground"
            >
              <span
                v-if="pedido.precio_final_total !== null"
                class="font-medium text-foreground tabular-nums"
              >
                Total: {{ formatCurrency(pedido.precio_final_total) }}
              </span>
              <span v-if="pedido.entrega?.municipio" class="inline-flex items-center gap-1">
                <MapPin class="size-3.5 shrink-0" aria-hidden="true" />
                {{ pedido.entrega.municipio }}
              </span>
            </div>
          </div>

          <div class="text-left text-xs sm:shrink-0 sm:text-right">
            <p class="text-muted-foreground">
              Solicitado: {{ formatDate(pedido.fecha_solicitud) }}
            </p>
            <p v-if="fechaSolicitadaTexto(pedido)" class="mt-0.5 font-medium text-foreground">
              Fecha pedida: {{ fechaSolicitadaTexto(pedido) }}
            </p>
          </div>
        </div>

        <!-- Modificaciones: descripción + miniaturas con visor inline -->
        <div v-if="modificaciones(pedido).length" class="mt-4 space-y-3">
          <div
            v-for="linea in modificaciones(pedido)"
            :key="linea.id"
            class="rounded-lg border border-border bg-muted/50 p-3.5"
          >
            <p class="text-xs font-medium text-muted-foreground">Modificación solicitada</p>
            <p class="mt-1 text-sm text-foreground">{{ linea.descripcion_cliente }}</p>
            <div v-if="linea.imagenes.length" class="mt-2.5 flex flex-wrap gap-2">
              <button
                v-for="(img, idx) in linea.imagenes"
                :key="img.id"
                type="button"
                :aria-label="`Ampliar foto de referencia ${idx + 1} de ${referenciaPedido(pedido)}`"
                class="block size-16 overflow-hidden rounded-md border border-border transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                @click="abrirFotoLightbox(pedido, img, idx)"
              >
                <img
                  :src="resolveProductImageUrl(img.url)"
                  :alt="img.alt ?? `Referencia ${idx + 1} de la modificación`"
                  class="size-full object-cover"
                />
              </button>
            </div>
          </div>
        </div>

        <!-- Líneas fijas (se muestran también en pedidos mixtos) -->
        <div v-if="lineasFijas(pedido).length" class="mt-4">
          <p
            v-if="modificaciones(pedido).length"
            class="mb-1.5 text-xs font-medium text-muted-foreground"
          >
            Productos fijos incluidos
          </p>
          <ul class="space-y-1 text-sm text-muted-foreground">
            <li
              v-for="linea in lineasFijas(pedido)"
              :key="linea.id"
              class="line-clamp-2"
            >
              • {{ linea.descripcion_cliente }}
            </li>
          </ul>
        </div>

        <!-- Barra de acciones diferenciadas por tipo de solicitud -->
        <div class="mt-4 flex flex-wrap items-center gap-2 border-t border-border/60 pt-4">
          <template v-if="pedido.estado === 'PENDIENTE_CONFIRMACION'">
            <Button
              type="button"
              class="min-h-11 bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta-hover sm:min-h-10"
              :aria-label="`Confirmar pedido ${referenciaPedido(pedido)}`"
              @click="abrirConfirmacionRapida(pedido)"
            >
              Confirmar pedido
            </Button>
            <Button as-child variant="outline" class="min-h-11 sm:min-h-10">
              <RouterLink
                :to="detalleRoute(pedido)"
                :aria-label="`Ver detalle de ${referenciaPedido(pedido)}`"
              >
                Ver detalle
              </RouterLink>
            </Button>
          </template>

          <Button
            v-else
            as-child
            class="min-h-11 bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta-hover sm:min-h-10"
          >
            <RouterLink
              :to="detalleRoute(pedido)"
              :aria-label="`Cotizar solicitud ${referenciaPedido(pedido)}`"
            >
              Cotizar solicitud
            </RouterLink>
          </Button>

          <Button
            v-if="hayContacto"
            as="a"
            variant="outline"
            :href="enlaceFacebook(pedido)"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="`Contactar por Facebook sobre ${referenciaPedido(pedido)} (abre en nueva pestaña)`"
            class="min-h-11 sm:min-h-10"
          >
            <MessageCircle class="size-4" aria-hidden="true" />
            Contactar por Facebook
            <ExternalLink class="size-3.5 opacity-70" aria-hidden="true" />
          </Button>
        </div>
      </article>
    </div>

    <!-- Modal de confirmación rápida para pedidos fijos (PENDIENTE_CONFIRMACION) -->
    <Dialog
      :open="accionesConfirmar.dialogo.value === 'confirmar'"
      @update:open="(abierto) => !abierto && cerrarConfirmacionRapida()"
    >
      <DialogContent class="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            Confirmar pedido
            <span v-if="pedidoAConfirmar" class="font-mono text-brand-ink">
              {{ referenciaPedido(pedidoAConfirmar) }}
            </span>
          </DialogTitle>
          <DialogDescription>
            Se revalida la disponibilidad en agenda. Si requiere anticipo pasará a
            <strong>Esperando anticipo</strong>; de lo contrario quedará <strong>Confirmado</strong>.
          </DialogDescription>
        </DialogHeader>

        <div v-if="pedidoAConfirmar" class="space-y-4">
          <div class="space-y-2 rounded-lg border border-border bg-muted/50 p-3 text-sm">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-medium text-foreground">
                {{ getClienteNombre(pedidoAConfirmar) }}
              </span>
              <span
                v-if="pedidoAConfirmar.precio_final_total !== null"
                class="font-semibold text-foreground tabular-nums"
              >
                {{ formatCurrency(pedidoAConfirmar.precio_final_total) }}
              </span>
            </div>
            <p
              v-if="pedidoAConfirmar.entrega?.municipio"
              class="inline-flex items-center gap-1 text-xs text-muted-foreground"
            >
              <MapPin class="size-3.5 shrink-0" aria-hidden="true" />
              {{ pedidoAConfirmar.entrega.municipio }}
            </p>
            <p
              v-if="fechaSolicitadaTexto(pedidoAConfirmar)"
              class="text-xs text-muted-foreground"
            >
              Fecha pedida por el cliente:
              <span class="font-medium text-foreground">
                {{ fechaSolicitadaTexto(pedidoAConfirmar) }}
              </span>
            </p>
            <ul
              v-if="pedidoAConfirmar.productos.length"
              class="space-y-0.5 border-t border-border/60 pt-2 text-xs text-muted-foreground"
            >
              <li
                v-for="linea in pedidoAConfirmar.productos"
                :key="linea.id"
                class="line-clamp-2"
              >
                • {{ linea.descripcion_cliente }}
              </li>
            </ul>
          </div>

          <p class="text-sm text-muted-foreground">
            Puedes mantener la fecha pedida o elegir otro día disponible antes de confirmar.
          </p>

          <div class="flex flex-col items-start gap-4 sm:flex-row">
            <DisponibilidadCalendar
              v-model:mes-visible="accionesConfirmar.disponibilidad.mesVisible.value"
              v-model:fecha-seleccionada="accionesConfirmar.fechaElegida.value"
              :dias-disponibles="accionesConfirmar.disponibilidad.diasDisponibles.value"
              :dias-deshabilitados="accionesConfirmar.disponibilidad.diasDeshabilitados.value"
              :min-fecha="accionesConfirmar.disponibilidad.minFecha.value"
              :cargando="accionesConfirmar.disponibilidad.cargandoMes.value"
            />
            <div class="min-w-0 flex-1 space-y-2 text-sm">
              <p class="text-xs font-medium text-muted-foreground">Fecha a confirmar</p>
              <p v-if="accionesConfirmar.fechaElegida.value" class="font-medium text-foreground">
                {{ capitalizeFirst(formatDiaISO(accionesConfirmar.fechaElegida.value)) }}
              </p>
              <p v-else class="text-muted-foreground">Elige un día disponible.</p>

              <p
                v-if="accionesConfirmar.disponibilidad.evaluando.value"
                role="status"
                aria-live="polite"
                class="flex items-center gap-1.5 text-xs text-muted-foreground"
              >
                <Loader2 class="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                Validando disponibilidad…
              </p>

              <div
                v-else-if="diaNoDisponible"
                role="alert"
                class="space-y-1.5 rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive dark:text-destructive-foreground"
              >
                <p class="font-medium">Ese día ya no está disponible en agenda. Elige otro.</p>
                <ul v-if="motivosNoDisponible.length" class="list-disc pl-4">
                  <li v-for="motivo in motivosNoDisponible" :key="motivo">{{ motivo }}</li>
                </ul>
                <div v-if="sugerenciasDisponibles.length" class="flex flex-wrap gap-1.5 pt-1">
                  <button
                    v-for="sug in sugerenciasDisponibles"
                    :key="sug"
                    type="button"
                    class="min-h-9 rounded border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    @click="seleccionarSugerencia(sug)"
                  >
                    {{ capitalizeFirst(formatDiaISO(sug)) }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div
            v-if="accionesConfirmar.errorAccion.value"
            role="alert"
            class="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive dark:text-destructive-foreground"
          >
            <AlertCircle class="size-4 shrink-0" aria-hidden="true" />
            <span>{{ accionesConfirmar.errorAccion.value }}</span>
          </div>
        </div>

        <DialogFooter class="flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Button
            v-if="pedidoAConfirmar"
            as-child
            variant="ghost"
            class="min-h-11 text-muted-foreground hover:text-foreground sm:min-h-10"
          >
            <RouterLink :to="detalleRoute(pedidoAConfirmar)">
              Abrir detalle completo
            </RouterLink>
          </Button>
          <div class="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              :disabled="accionesConfirmar.guardando.value"
              class="min-h-11 sm:min-h-10"
              @click="cerrarConfirmacionRapida"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              :disabled="!puedeEnviarConfirmar"
              class="min-h-11 bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta-hover sm:min-h-10"
              @click="accionesConfirmar.confirmar"
            >
              {{ accionesConfirmar.guardando.value ? "Confirmando…" : "Confirmar pedido" }}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- Visor inline (lightbox) para fotos de referencia -->
    <Dialog
      :open="Boolean(fotoActiva)"
      @update:open="(abierto) => !abierto && (fotoActiva = null)"
    >
      <DialogContent class="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            Foto de referencia
            <span v-if="fotoActiva" class="font-mono text-brand-ink">
              {{ fotoActiva.referencia }}
            </span>
          </DialogTitle>
          <DialogDescription v-if="fotoActiva">
            {{ fotoActiva.alt }}
          </DialogDescription>
        </DialogHeader>

        <div v-if="fotoActiva" class="overflow-hidden rounded-lg border border-border bg-muted/40">
          <img
            :src="fotoActiva.url"
            :alt="fotoActiva.alt"
            class="max-h-[65dvh] w-full object-contain"
          />
        </div>

        <DialogFooter class="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button
            v-if="fotoActiva"
            as="a"
            variant="outline"
            :href="fotoActiva.url"
            target="_blank"
            rel="noopener noreferrer"
            class="min-h-11 sm:min-h-10"
          >
            <ExternalLink class="size-4" aria-hidden="true" />
            Abrir original en nueva pestaña
          </Button>
          <Button
            type="button"
            variant="outline"
            class="min-h-11 sm:min-h-10"
            @click="fotoActiva = null"
          >
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
