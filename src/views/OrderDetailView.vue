<script setup lang="ts">
import { ref, computed, watch, nextTick, onBeforeUnmount } from "vue";
import { onBeforeRouteLeave, useRoute, type RouteLocationRaw } from "vue-router";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquare,
  RefreshCw,
  Sparkles,
} from "lucide-vue-next";
import { toast } from "vue-sonner";
import { ProductApi, resolveProductImageUrl } from "@/services/products/productApi";
import { ProductHistoryApi } from "@/services/history/productHistoryApi";
import {
  esMontoValidoDosDecimales,
  normalizarMontoAlSalir,
  redondearMontoDosDecimales,
  sanitizarMontoDosDecimales,
  usePedidoAdminAcciones,
} from "@/composables/orders/usePedidoAdminAcciones";
import { DisponibilidadCalendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PedidoDetalleDto } from "@/types/orders/orderHistoryDto";
import type { ProductDto } from "@/types/products/ProductDto";
import {
  capitalizeFirst,
  formatCurrency,
  formatDate,
  formatDateLong,
  formatDiaISO,
  getAnticipoResumen,
  getClienteNombre,
  getEntregaPendienteTexto,
  getEntregaTexto,
  getEstadoColor,
  getEstadoDescription,
  getEstadoLabel,
  type AnticipoResumen,
} from "@/utils/orderDisplay";

const route = useRoute();
const loading = ref(true);
const error = ref("");
const productHistoryApi = new ProductHistoryApi();
const productApi = new ProductApi();

const pedido = ref<PedidoDetalleDto | null>(null);
const product = ref<ProductDto | null>(null);
const copiadoRef = ref(false);
let copiadoTimer: number | undefined;
const intentoCotizar = ref(false);
const camposTocados = ref<Record<number, boolean>>({});
const confirmandoDescarte = ref(false);
const panelAccionRef = ref<HTMLElement | null>(null);

const productId = computed(() => Number(route.params.id));
const pedidoId = computed(() => Number(route.params.pedidoId));
// La vista se usa desde el flujo de un producto (`/products/:id/orders/:pedidoId`)
// y desde el historial global (`/orders/:pedidoId`, sin productId).
const hasProductId = computed(() => Number.isInteger(productId.value) && productId.value > 0);

const backLink = computed<RouteLocationRaw>(() =>
  hasProductId.value
    ? { name: "admin-product-orders", params: { id: productId.value } }
    : { name: "admin-orders" },
);

const backLinkLabel = computed(() => {
  if (!hasProductId.value) return "Volver al historial de pedidos";
  if (product.value?.nombre) return `Volver a pedidos de ${product.value.nombre}`;
  return "Volver a pedidos del producto";
});

const fetchPedido = async () => {
  loading.value = true;
  error.value = "";
  try {
    const [pedidoData, productData] = await Promise.all([
      productHistoryApi.getOrderById(pedidoId.value),
      hasProductId.value
        ? productApi.getProductById(productId.value).catch(() => null)
        : Promise.resolve(null),
    ]);
    pedido.value = pedidoData;
    product.value = productData;
    if (!pedido.value) {
      error.value = "No encontramos este pedido. Verifica el enlace o vuelve al historial.";
    }
  } catch {
    error.value = "No pudimos cargar el detalle del pedido. Intenta nuevamente.";
  } finally {
    loading.value = false;
  }
};

// Título: nombre del pedido y, si no tiene, el nombre del producto como respaldo.
const tituloPedido = computed(() => {
  if (!pedido.value) return "";
  return pedido.value.nombre?.trim() || product.value?.nombre || `Pedido #${pedido.value.id}`;
});

// Los pedidos sin fecha acordada (COTIZANDO / PENDIENTE_CONFIRMACION) muestran un
// marcador en lugar de la fecha/cuenta regresiva.
const entregaTexto = computed(() => {
  const fecha = pedido.value?.fecha_entrega_acordada;
  return fecha ? getEntregaTexto(fecha) : "";
});

const fechaEntregaTexto = computed(() => {
  if (!pedido.value) return "";
  const fecha = pedido.value.fecha_entrega_acordada;
  return fecha
    ? capitalizeFirst(formatDateLong(fecha))
    : getEntregaPendienteTexto(pedido.value.estado);
});

// Fecha que pidió el cliente (solo pedidos fijos por confirmar).
const fechaSolicitadaTexto = computed(() => {
  const fecha = pedido.value?.fecha_entrega_solicitada;
  return fecha ? capitalizeFirst(formatDiaISO(fecha.slice(0, 10))) : "";
});

const saldoPendiente = computed<number | null>(() => {
  const p = pedido.value;
  if (!p || p.precio_final_total === null || p.precio_final_total === undefined) return null;
  return Math.max(0, Number(p.precio_final_total) - Number(p.anticipo_pagado ?? 0));
});

const anticipoResumen = computed<AnticipoResumen | null>(() =>
  pedido.value ? getAnticipoResumen(pedido.value) : null,
);

const anticipoBadgeLabel = computed(() => {
  if (!anticipoResumen.value) return "";
  return anticipoResumen.value.tone === "partial" ? "Parcial" : anticipoResumen.value.label;
});

const getAnticipoBadgeClass = (tone: AnticipoResumen["tone"]): string => {
  if (tone === "paid") return "bg-success text-success-foreground ring-success-border";
  if (tone === "partial") return "bg-brand-surface text-brand-ink ring-brand-border";
  return "bg-warning text-warning-foreground ring-warning-border";
};

const entrega = computed(() => pedido.value?.entrega ?? null);

// Línea de dirección legible a partir de los campos de `pedido_entrega`.
const direccionTexto = computed(() => {
  const e = entrega.value;
  if (!e) return "";
  return [e.calle, e.numero_casa, e.municipio].filter(Boolean).join(", ");
});

const tieneDatosEntrega = computed(() => {
  const e = entrega.value;
  if (!e) return false;
  return Boolean(
    direccionTexto.value ||
      e.referencia ||
      e.notas ||
      e.maps_url ||
      pedido.value?.maps_url_omitida,
  );
});

// Acciones admin (confirmar / cotizar). Refresca el detalle in-situ con lo que
// devuelve el backend, sin un segundo round-trip.
const acciones = usePedidoAdminAcciones(
  () => pedido.value,
  (detalle) => {
    pedido.value = detalle;
  },
);

const cotizandoActivo = computed(() => acciones.dialogo.value === "cotizar");
const confirmandoActivo = computed(() => acciones.dialogo.value === "confirmar");
const accionActiva = computed(() => acciones.dialogo.value !== null);

const lineasCotizarPorId = computed(() => {
  const mapa = new Map<number, (typeof acciones.lineasCotizar.value)[number]>();
  for (const linea of acciones.lineasCotizar.value) {
    mapa.set(linea.producto_pedido_id, linea);
  }
  return mapa;
});

const esPrecioValido = (valor: number | string): boolean => esMontoValidoDosDecimales(valor);

const mensajeErrorPrecio = (valor: number | string): string => {
  const texto = String(valor).trim();
  const n = Number(texto);
  if (texto !== "" && Number.isFinite(n) && n >= 0 && !esPrecioValido(valor)) {
    return "Usa como máximo 2 decimales (ej. 2342.65).";
  }
  return "Ingresa un precio válido mayor o igual a 0.";
};

const onPrecioInput = (
  linea: (typeof acciones.lineasCotizar.value)[number],
  event: Event,
) => {
  const input = event.target as HTMLInputElement | null;
  if (!input) return;
  const limpio = sanitizarMontoDosDecimales(input.value);
  if (input.value !== limpio) {
    input.value = limpio;
  }
  linea.precio = limpio;
};

const onPrecioBlur = (linea: (typeof acciones.lineasCotizar.value)[number]) => {
  camposTocados.value[linea.producto_pedido_id] = true;
  linea.precio = normalizarMontoAlSalir(linea.precio);
};

const esTiempoValido = (valor: number | string): boolean => {
  const texto = String(valor).trim();
  if (texto === "") return true;
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0;
};

const mostrarErrorPrecio = (productoPedidoId: number, valor: number | string): boolean =>
  (intentoCotizar.value || Boolean(camposTocados.value[productoPedidoId])) &&
  !esPrecioValido(valor);

const mostrarErrorTiempo = (valor: number | string): boolean => !esTiempoValido(valor);

const totalCotizado = computed(() =>
  acciones.lineasCotizar.value.reduce((suma, linea) => {
    const n = Number(linea.precio);
    return suma + (String(linea.precio).trim() !== "" && Number.isFinite(n) && n >= 0 ? n : 0);
  }, 0),
);

const costoComponentesTotal = computed(() => {
  const productos = pedido.value?.productos ?? [];
  return productos.reduce(
    (sumaPedido, prod) =>
      sumaPedido +
      (prod.componentes ?? []).reduce(
        (sumaComp, comp) =>
          sumaComp + Number(comp.cantidad) * Number(comp.costo_unitario_congelado ?? 0),
        0,
      ),
    0,
  );
});

const margenEstimado = computed(() => totalCotizado.value - costoComponentesTotal.value);

const hayPrecioEnCero = computed(
  () =>
    acciones.lineasCotizar.value.length > 0 &&
    acciones.lineasCotizar.value.every((l) => esPrecioValido(l.precio)) &&
    totalCotizado.value === 0,
);

const bajoCostoComponentes = computed(
  () =>
    costoComponentesTotal.value > 0 &&
    acciones.lineasCotizar.value.some((l) => esPrecioValido(l.precio)) &&
    totalCotizado.value < costoComponentesTotal.value,
);

const formatTiempoLegible = (minutos: number): string => {
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto > 0 ? `${horas} h ${resto} min` : `${horas} h`;
};

const disponibilidadOcupada = computed(
  () => acciones.disponibilidad.cargandoMes.value || acciones.disponibilidad.evaluando.value,
);

const fechaNoDisponible = computed(() =>
  Boolean(
    acciones.disponibilidad.evaluacion.value &&
      !acciones.disponibilidad.evaluacion.value.disponible,
  ),
);

const motivosNoDisponible = computed(
  () => acciones.disponibilidad.evaluacion.value?.motivos ?? [],
);

const sugerenciasDisponibles = computed(() =>
  (acciones.disponibilidad.evaluacion.value?.sugerencias ?? []).slice(0, 4),
);

const descripcionConfirmar = computed(() => {
  if (product.value?.requiere_anticipo === true) {
    return "Al confirmar, se reserva la fecha en agenda y el pedido pasará a Esperando anticipo.";
  }
  if (product.value?.requiere_anticipo === false) {
    return "Al confirmar, se reserva la fecha en agenda y el pedido quedará Confirmado.";
  }
  return "Al confirmar, se reserva la fecha acordada en agenda y el pedido avanza al siguiente estado.";
});

const tieneCambiosSinGuardar = computed(() => {
  const p = pedido.value;
  if (!p || !accionActiva.value) return false;
  if (cotizandoActivo.value) {
    if (acciones.fechaElegida.value !== null) return true;
    return acciones.lineasCotizar.value.some((linea) => {
      const original = p.productos.find((prod) => prod.id === linea.producto_pedido_id);
      const precioOrig = original?.precio_fijado_admin ?? "";
      const tiempoOrig = original?.tiempo_total_estimado_minutos ?? "";
      return String(linea.precio) !== String(precioOrig) || String(linea.tiempo) !== String(tiempoOrig);
    });
  }
  const fechaSolicitada = p.fecha_entrega_solicitada?.slice(0, 10) ?? null;
  return acciones.fechaElegida.value !== fechaSolicitada;
});

const resetearEstadoLocal = () => {
  intentoCotizar.value = false;
  camposTocados.value = {};
  confirmandoDescarte.value = false;
};

const abrirPanelCotizar = async () => {
  resetearEstadoLocal();
  acciones.abrirCotizar();
  await nextTick();
  panelAccionRef.value?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
};

const abrirPanelConfirmar = async () => {
  resetearEstadoLocal();
  acciones.abrirConfirmar();
  await nextTick();
  panelAccionRef.value?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
};

const cerrarAccionForzado = () => {
  resetearEstadoLocal();
  acciones.cerrar();
};

const solicitarCerrarAccion = () => {
  if (acciones.guardando.value) return;
  if (tieneCambiosSinGuardar.value && !confirmandoDescarte.value) {
    confirmandoDescarte.value = true;
    return;
  }
  cerrarAccionForzado();
};

const aplicarEstimacionIA = (productoPedidoId: number, monto: number) => {
  const linea = lineasCotizarPorId.value.get(productoPedidoId);
  if (!linea) return;
  linea.precio = redondearMontoDosDecimales(monto);
  camposTocados.value[productoPedidoId] = true;
};

const enviarAccion = async () => {
  if (acciones.guardando.value || disponibilidadOcupada.value) return;

  if (confirmandoActivo.value) {
    if (fechaNoDisponible.value) return;
    await acciones.confirmar();
    if (!accionActiva.value) resetearEstadoLocal();
    return;
  }

  if (cotizandoActivo.value) {
    intentoCotizar.value = true;

    const primeraLineaInvalida = acciones.lineasCotizar.value.find(
      (l) => !esPrecioValido(l.precio) || !esTiempoValido(l.tiempo),
    );
    if (primeraLineaInvalida) {
      await nextTick();
      const targetId = !esPrecioValido(primeraLineaInvalida.precio)
        ? `cotizar-precio-${primeraLineaInvalida.producto_pedido_id}`
        : `cotizar-tiempo-${primeraLineaInvalida.producto_pedido_id}`;
      const el = document.getElementById(targetId);
      el?.focus();
      el?.scrollIntoView?.({ behavior: "smooth", block: "center" });
      return;
    }

    if (!acciones.fechaElegida.value || fechaNoDisponible.value) {
      panelAccionRef.value?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
      return;
    }

    await acciones.cotizar();
    if (!accionActiva.value) resetearEstadoLocal();
  }
};

const seleccionarSugerencia = (diaIso: string) => {
  acciones.disponibilidad.mesVisible.value = diaIso.slice(0, 7);
  acciones.fechaElegida.value = diaIso;
};

const copiarReferencia = async () => {
  const refPublica = pedido.value?.referencia_publica;
  if (!refPublica) return;
  try {
    await navigator.clipboard.writeText(refPublica);
    copiadoRef.value = true;
    toast.success("Referencia copiada.");
    window.clearTimeout(copiadoTimer);
    copiadoTimer = window.setTimeout(() => {
      copiadoRef.value = false;
    }, 2000);
  } catch {
    toast.error("No se pudo copiar la referencia.");
  }
};

onBeforeRouteLeave(() => {
  if (!tieneCambiosSinGuardar.value) return true;
  return window.confirm("Tienes cambios sin guardar en este pedido. ¿Quieres salir y descartarlos?");
});

onBeforeUnmount(() => {
  window.clearTimeout(copiadoTimer);
});

watch(
  [pedidoId, productId],
  () => {
    cerrarAccionForzado();
    void fetchPedido();
  },
  { immediate: true },
);
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 pb-6 sm:px-6">
    <router-link
      :to="backLink"
      class="text-muted-foreground hover:text-foreground focus-visible:ring-ring mb-4 inline-flex items-center gap-1.5 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
    >
      <ArrowLeft class="size-4" aria-hidden="true" />
      <span>{{ backLinkLabel }}</span>
    </router-link>

    <!-- Estado de carga estructural -->
    <div
      v-if="loading"
      role="status"
      aria-live="polite"
      aria-label="Cargando detalle del pedido"
      class="space-y-6"
    >
      <div class="border-border bg-card overflow-hidden rounded-xl border shadow-xs">
        <div class="border-border bg-muted/40 flex items-center justify-between border-b px-6 py-4">
          <div class="flex items-center gap-3">
            <div class="bg-muted h-6 w-48 animate-pulse rounded" />
            <div class="bg-muted h-5 w-24 animate-pulse rounded-full" />
          </div>
          <div class="bg-muted h-4 w-32 animate-pulse rounded" />
        </div>
        <div class="space-y-6 p-6">
          <div class="bg-muted/60 h-20 w-full animate-pulse rounded-lg" />
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div v-for="i in 4" :key="i" class="space-y-2">
              <div class="bg-muted h-3 w-20 animate-pulse rounded" />
              <div class="bg-muted h-5 w-28 animate-pulse rounded" />
            </div>
          </div>
        </div>
      </div>
      <div class="border-border bg-card h-36 animate-pulse rounded-xl border" />
      <span class="sr-only">Cargando pedido…</span>
    </div>

    <!-- Estado de error con recuperación -->
    <div
      v-else-if="error"
      role="alert"
      class="border-destructive/30 bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-4 rounded-xl border p-5"
    >
      <p class="text-sm font-medium">{{ error }}</p>
      <Button type="button" variant="outline" size="sm" @click="fetchPedido">
        <RefreshCw class="size-3.5" aria-hidden="true" />
        Reintentar
      </Button>
    </div>

    <!-- Contenido principal -->
    <div v-else-if="pedido" class="space-y-6">
      <section class="border-border bg-card text-card-foreground overflow-hidden rounded-xl border shadow-xs">
        <!-- Cabecera de identidad y estado -->
        <div
          class="border-border bg-muted/40 flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4"
        >
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="text-foreground text-xl font-bold tracking-tight">
              {{ tituloPedido }}
              <small class="text-muted-foreground ml-1.5 text-sm font-normal tabular-nums">
                #{{ pedido.id }}
              </small>
            </h1>
            <span
              :class="[
                'inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset',
                getEstadoColor(pedido.estado),
              ]"
            >
              {{ getEstadoLabel(pedido.estado) }}
            </span>
            <span
              v-if="pedido.retrasado"
              class="bg-warning text-warning-foreground ring-warning-border inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset"
            >
              Retrasado
            </span>
            <div
              v-if="pedido.referencia_publica"
              class="border-border bg-card inline-flex items-center gap-1 rounded-md border pl-2.5 pr-1 py-0.5"
            >
              <span class="text-foreground font-mono text-xs tabular-nums">
                {{ pedido.referencia_publica }}
              </span>
              <button
                type="button"
                :aria-label="copiadoRef ? 'Referencia copiada' : 'Copiar referencia del pedido'"
                class="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex size-8 items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2"
                @click="copiarReferencia"
              >
                <Check v-if="copiadoRef" class="text-success-foreground size-3.5" aria-hidden="true" />
                <Copy v-else class="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
          <span class="text-muted-foreground text-sm">
            Solicitado: {{ formatDate(pedido.fecha_solicitud) }}
          </span>
        </div>

        <!-- Franja operativa siempre presente (acción primaria o guía de estado) -->
        <div
          class="border-border bg-card flex flex-wrap items-center justify-between gap-3 border-b px-6 py-3.5"
        >
          <p class="text-muted-foreground text-sm">
            <template v-if="cotizandoActivo">
              Editando cotización: revisa fotos y costos antes de guardar.
            </template>
            <template v-else-if="confirmandoActivo">
              Validando fecha de entrega en agenda antes de confirmar.
            </template>
            <template v-else>
              {{ getEstadoDescription(pedido.estado) }}
            </template>
          </p>

          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-if="acciones.puedeConfirmar.value && !confirmandoActivo"
              type="button"
              class="bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta-hover"
              @click="abrirPanelConfirmar"
            >
              Confirmar pedido
            </Button>
            <Button
              v-else-if="acciones.puedeCotizar.value && !cotizandoActivo"
              type="button"
              class="bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta-hover"
              @click="abrirPanelCotizar"
            >
              Cotizar pedido
            </Button>
            <template v-else-if="!accionActiva">
              <router-link
                to="/admin/conversaciones"
                class="border-border text-foreground hover:bg-accent focus-visible:ring-ring inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2"
              >
                <MessageSquare class="size-3.5" aria-hidden="true" />
                Conversaciones
              </router-link>
              <router-link
                to="/admin/agenda"
                class="border-border text-foreground hover:bg-accent focus-visible:ring-ring inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2"
              >
                <Calendar class="size-3.5" aria-hidden="true" />
                Ver agenda
              </router-link>
            </template>
          </div>
        </div>

        <div class="space-y-6 p-6">
          <!-- Bloque de fecha de entrega con tokens semánticos -->
          <div
            :class="[
              'flex flex-wrap items-center gap-4 rounded-lg border px-5 py-4',
              pedido.retrasado
                ? 'border-warning-border bg-warning/60 text-warning-foreground'
                : 'border-brand-border bg-brand-surface/45 text-brand-ink',
            ]"
          >
            <div
              :class="[
                'flex size-11 shrink-0 items-center justify-center rounded-full border',
                pedido.retrasado
                  ? 'border-warning-border bg-card/80 text-warning-foreground'
                  : 'border-brand-border bg-card/80 text-brand-ink',
              ]"
            >
              <Calendar class="size-5" aria-hidden="true" />
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-xs font-medium tracking-wide uppercase opacity-80">
                Fecha de entrega
              </p>
              <p class="text-lg leading-tight font-bold">
                {{ fechaEntregaTexto }}
              </p>
              <p
                v-if="fechaSolicitadaTexto && !pedido.fecha_entrega_acordada"
                class="mt-0.5 text-xs opacity-85"
              >
                Pedida por el cliente: {{ fechaSolicitadaTexto }}
              </p>
            </div>
            <span
              v-if="entregaTexto"
              :class="[
                'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums',
                pedido.retrasado
                  ? 'border-warning-border bg-card text-warning-foreground'
                  : 'border-brand-border bg-card text-brand-ink',
              ]"
            >
              {{ entregaTexto }}
            </span>
          </div>

          <!-- Resumen operativo y financiero -->
          <dl class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div class="border-border bg-muted/30 rounded-lg border p-3.5">
              <dt class="text-muted-foreground text-xs font-medium">Cliente</dt>
              <dd class="text-foreground mt-1 font-medium">{{ getClienteNombre(pedido) }}</dd>
            </div>
            <div class="border-border bg-muted/30 rounded-lg border p-3.5">
              <dt class="text-muted-foreground text-xs font-medium">Precio final</dt>
              <dd class="text-foreground mt-1 text-base font-semibold tabular-nums">
                {{ formatCurrency(pedido.precio_final_total) }}
              </dd>
            </div>
            <div class="border-border bg-muted/30 rounded-lg border p-3.5">
              <dt class="text-muted-foreground text-xs font-medium">Anticipo pagado</dt>
              <dd class="mt-1 flex flex-wrap items-center gap-2">
                <span class="text-foreground font-medium tabular-nums">
                  {{ formatCurrency(pedido.anticipo_pagado) }}
                </span>
                <span
                  v-if="anticipoResumen"
                  :class="[
                    'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
                    getAnticipoBadgeClass(anticipoResumen.tone),
                  ]"
                >
                  {{ anticipoBadgeLabel }}
                </span>
              </dd>
            </div>
            <div class="border-border bg-muted/30 rounded-lg border p-3.5">
              <dt class="text-muted-foreground text-xs font-medium">Saldo pendiente</dt>
              <dd
                :class="[
                  'mt-1 text-base font-semibold tabular-nums',
                  saldoPendiente === 0 ? 'text-success-foreground' : 'text-foreground',
                ]"
              >
                {{ formatCurrency(saldoPendiente) }}
              </dd>
            </div>
          </dl>

          <!-- Dirección de entrega (solo si hay datos reales o aviso de omisión) -->
          <div v-if="tieneDatosEntrega && entrega" class="border-border border-t pt-4">
            <p class="text-muted-foreground mb-2 flex items-center gap-1.5 text-xs font-medium">
              <MapPin class="size-3.5" aria-hidden="true" /> Dirección de entrega
            </p>
            <p v-if="direccionTexto" class="text-foreground text-sm font-medium">
              {{ direccionTexto }}
            </p>
            <p v-if="entrega.referencia" class="text-muted-foreground mt-0.5 text-sm">
              Referencia: {{ entrega.referencia }}
            </p>
            <p v-if="entrega.notas" class="text-muted-foreground mt-0.5 text-sm">
              Notas: {{ entrega.notas }}
            </p>
            <a
              v-if="entrega.maps_url"
              :href="entrega.maps_url"
              target="_blank"
              rel="noopener noreferrer"
              class="text-brand-ink focus-visible:ring-ring mt-2 inline-flex items-center gap-1.5 rounded-sm text-sm font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            >
              <ExternalLink class="size-3.5" aria-hidden="true" />
              <span>Ver en Google Maps</span>
              <span class="sr-only"> (abre en nueva pestaña)</span>
            </a>
            <p
              v-else-if="pedido.maps_url_omitida"
              class="border-warning-border bg-warning/70 text-warning-foreground mt-2 inline-block rounded-md border px-3 py-1.5 text-xs font-medium"
            >
              El cliente no compartió su ubicación de Google Maps.
            </p>
          </div>

          <div v-if="pedido.notas_admin" class="border-border border-t pt-4">
            <p class="text-muted-foreground mb-1 text-xs font-medium">
              Notas del administrador
            </p>
            <p class="text-foreground whitespace-pre-line text-sm">{{ pedido.notas_admin }}</p>
          </div>
        </div>
      </section>

      <!-- Líneas de producto + Panel lateral unificado (Cotizar o Confirmar) -->
      <form
        id="form-accion-pedido"
        novalidate
        :class="[
          'gap-6',
          accionActiva
            ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start'
            : 'space-y-4',
        ]"
        @submit.prevent="enviarAccion"
        @keydown.escape="accionActiva && solicitarCerrarAccion()"
      >
        <section class="space-y-4">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h2 class="text-foreground text-lg font-semibold">Productos del pedido</h2>
            <span v-if="cotizandoActivo" class="text-brand-ink text-xs font-medium">
              Fija precio y tiempo directamente sobre cada línea
            </span>
          </div>

          <div
            v-if="!pedido.productos?.length"
            class="border-border bg-card text-muted-foreground rounded-xl border p-6 text-center text-sm"
          >
            Este pedido no tiene líneas de producto registradas.
          </div>

          <div
            v-for="(productoPedido, indexProd) in pedido.productos"
            :key="productoPedido.id"
            class="border-border bg-card text-card-foreground rounded-xl border p-5 shadow-xs"
          >
            <div class="flex flex-wrap gap-4">
              <a
                v-if="productoPedido.foto_referencia_url"
                :href="resolveProductImageUrl(productoPedido.foto_referencia_url)"
                target="_blank"
                rel="noopener noreferrer"
                :aria-label="`Abrir foto principal de ${productoPedido.descripcion_cliente || `línea ${indexProd + 1}`} en nueva pestaña`"
                class="border-border focus-visible:ring-ring block size-24 shrink-0 overflow-hidden rounded-lg border transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              >
                <img
                  :src="resolveProductImageUrl(productoPedido.foto_referencia_url)"
                  class="size-full object-cover"
                  :alt="`Foto de referencia de ${productoPedido.descripcion_cliente || `línea ${indexProd + 1}`}`"
                />
              </a>

              <div class="min-w-48 flex-1">
                <span
                  v-if="productoPedido.es_modificacion"
                  class="bg-brand-surface text-brand-ink ring-brand-border mb-1.5 inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset"
                >
                  Modificación
                </span>
                <p class="text-muted-foreground text-xs font-medium">Descripción del cliente</p>
                <p class="text-foreground mt-0.5 whitespace-pre-line text-sm">
                  {{ productoPedido.descripcion_cliente }}
                </p>
                <div
                  v-if="
                    productoPedido.precio_estimado_ia !== null &&
                    productoPedido.precio_estimado_ia !== undefined
                  "
                  class="mt-2 flex flex-wrap items-center gap-2 text-xs tabular-nums"
                >
                  <span class="text-muted-foreground">
                    Estimación orientativa IA:
                    <span class="text-foreground font-medium">
                      {{ formatCurrency(productoPedido.precio_estimado_ia) }}
                    </span>
                  </span>
                  <button
                    v-if="cotizandoActivo"
                    type="button"
                    class="border-brand-border bg-brand-surface/50 text-brand-ink hover:bg-brand-surface focus-visible:ring-ring inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2"
                    @click="aplicarEstimacionIA(productoPedido.id, productoPedido.precio_estimado_ia!)"
                  >
                    <Sparkles class="size-3" aria-hidden="true" />
                    Usar estimación
                  </button>
                </div>
              </div>

              <div class="text-right">
                <p class="text-muted-foreground text-xs font-medium">Precio fijado</p>
                <p class="text-foreground mt-0.5 text-sm font-semibold tabular-nums">
                  {{ formatCurrency(productoPedido.precio_fijado_admin) }}
                </p>
                <p
                  v-if="productoPedido.tiempo_total_estimado_minutos"
                  class="text-muted-foreground mt-1.5 text-xs tabular-nums"
                >
                  {{ formatTiempoLegible(productoPedido.tiempo_total_estimado_minutos) }} estimados
                </p>
              </div>
            </div>

            <!-- Fotos de referencia de la modificación subidas por el cliente -->
            <div v-if="productoPedido.imagenes?.length" class="mt-4">
              <p class="text-muted-foreground mb-2 text-xs font-medium">
                Fotos de referencia del cliente
              </p>
              <div class="flex flex-wrap gap-2">
                <a
                  v-for="(img, imgIdx) in productoPedido.imagenes"
                  :key="img.id"
                  :href="resolveProductImageUrl(img.url)"
                  target="_blank"
                  rel="noopener noreferrer"
                  :aria-label="`Abrir foto de referencia ${imgIdx + 1} en nueva pestaña`"
                  class="border-border focus-visible:ring-ring block size-20 overflow-hidden rounded-lg border transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                >
                  <img
                    :src="resolveProductImageUrl(img.url)"
                    :alt="
                      img.alt ??
                      `Foto de referencia ${imgIdx + 1} de ${productoPedido.descripcion_cliente || `línea ${indexProd + 1}`}`
                    "
                    class="size-full object-cover"
                  />
                </a>
              </div>
            </div>

            <!-- Componentes congelados -->
            <div
              v-if="productoPedido.componentes?.length"
              class="border-border mt-4 border-t pt-4"
            >
              <p class="text-muted-foreground mb-2 text-xs font-medium">
                Componentes utilizados
              </p>
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                <div
                  v-for="comp in productoPedido.componentes"
                  :key="comp.id"
                  class="border-border bg-muted/40 rounded-lg border p-2.5 text-xs"
                >
                  <p class="text-foreground font-medium">{{ comp.nombre }}</p>
                  <p class="text-muted-foreground mt-0.5 tabular-nums">
                    Cantidad: {{ comp.cantidad }} {{ comp.unidad_medida }}
                  </p>
                  <p class="text-muted-foreground tabular-nums">
                    Costo unitario: {{ formatCurrency(comp.costo_unitario_congelado) }}
                  </p>
                </div>
              </div>
            </div>

            <!-- Inputs inline de cotización por línea (mantiene fotos y costos visibles) -->
            <template
              v-for="linea in [lineasCotizarPorId.get(productoPedido.id)].filter(
                (item): item is NonNullable<typeof item> => Boolean(cotizandoActivo && item),
              )"
              :key="`cotizar-${linea.producto_pedido_id}`"
            >
              <div class="border-brand-border bg-brand-surface/25 mt-4 rounded-lg border p-4">
                <p class="text-brand-ink mb-3 text-xs font-semibold">Cotización de esta línea</p>
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div class="space-y-1.5">
                    <Label :for="`cotizar-precio-${linea.producto_pedido_id}`">
                      Precio final (MXN)
                    </Label>
                    <div class="relative">
                      <span
                        class="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm"
                        aria-hidden="true"
                      >
                        $
                      </span>
                      <input
                        :id="`cotizar-precio-${linea.producto_pedido_id}`"
                        :value="linea.precio"
                        type="text"
                        inputmode="decimal"
                        autocomplete="off"
                        placeholder="0.00"
                        class="border-input placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive flex h-9 w-full min-w-0 rounded-md border bg-transparent py-1 pr-3 pl-7 text-base tabular-nums shadow-sm transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
                        :aria-invalid="mostrarErrorPrecio(linea.producto_pedido_id, linea.precio)"
                        :aria-describedby="
                          mostrarErrorPrecio(linea.producto_pedido_id, linea.precio)
                            ? `cotizar-precio-error-${linea.producto_pedido_id}`
                            : undefined
                        "
                        @input="onPrecioInput(linea, $event)"
                        @blur="onPrecioBlur(linea)"
                      />
                    </div>
                    <p
                      v-if="mostrarErrorPrecio(linea.producto_pedido_id, linea.precio)"
                      :id="`cotizar-precio-error-${linea.producto_pedido_id}`"
                      role="alert"
                      class="text-destructive text-xs"
                    >
                      {{ mensajeErrorPrecio(linea.precio) }}
                    </p>
                  </div>

                  <div class="space-y-1.5">
                    <Label :for="`cotizar-tiempo-${linea.producto_pedido_id}`">
                      Minutos estimados (opcional)
                    </Label>
                    <div class="relative">
                      <Input
                        :id="`cotizar-tiempo-${linea.producto_pedido_id}`"
                        v-model.number="linea.tiempo"
                        type="number"
                        min="0"
                        placeholder="Ej. 60"
                        class="pr-12 tabular-nums"
                        :aria-invalid="mostrarErrorTiempo(linea.tiempo)"
                        :aria-describedby="
                          mostrarErrorTiempo(linea.tiempo)
                            ? `cotizar-tiempo-error-${linea.producto_pedido_id}`
                            : undefined
                        "
                      />
                      <span
                        class="text-muted-foreground pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs"
                        aria-hidden="true"
                      >
                        min
                      </span>
                    </div>
                    <p
                      v-if="mostrarErrorTiempo(linea.tiempo)"
                      :id="`cotizar-tiempo-error-${linea.producto_pedido_id}`"
                      role="alert"
                      class="text-destructive text-xs"
                    >
                      Los minutos no pueden ser negativos.
                    </p>
                  </div>
                </div>
              </div>
            </template>
          </div>
        </section>

        <!-- Panel lateral sticky unificado (Cotizar o Confirmar) -->
        <aside
          v-if="accionActiva"
          ref="panelAccionRef"
          :aria-label="
            cotizandoActivo
              ? 'Panel de cotización del pedido'
              : 'Panel de confirmación del pedido'
          "
          class="border-brand-border bg-card text-card-foreground space-y-5 rounded-xl border p-5 shadow-xs lg:sticky lg:top-20"
        >
          <div>
            <h2 class="text-foreground text-base font-semibold">
              {{ cotizandoActivo ? "Cotizar pedido" : "Confirmar pedido" }}
            </h2>
            <p class="text-muted-foreground mt-1 text-xs">
              {{
                cotizandoActivo
                  ? "Fija el precio por línea y la fecha acordada. El pedido pasará a esperar confirmación/anticipo del cliente."
                  : descripcionConfirmar
              }}
            </p>
          </div>

          <!-- Resumen financiero y de margen en vivo (Cotizar) -->
          <template v-if="cotizandoActivo">
            <dl class="border-border bg-muted/40 space-y-2 rounded-lg border p-3.5 text-sm">
              <div class="flex items-center justify-between gap-2">
                <dt class="text-muted-foreground text-xs">Total cotizado</dt>
                <dd class="text-foreground font-semibold tabular-nums">
                  {{ formatCurrency(totalCotizado) }}
                </dd>
              </div>
              <div class="flex items-center justify-between gap-2">
                <dt class="text-muted-foreground text-xs">Tiempo total estimado</dt>
                <dd class="text-foreground font-medium tabular-nums">
                  {{ formatTiempoLegible(acciones.minutosEstimados.value) }}
                </dd>
              </div>
              <template v-if="costoComponentesTotal > 0">
                <div class="border-border flex items-center justify-between gap-2 border-t pt-2">
                  <dt class="text-muted-foreground text-xs">Costo base componentes</dt>
                  <dd class="text-muted-foreground font-medium tabular-nums">
                    {{ formatCurrency(costoComponentesTotal) }}
                  </dd>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <dt class="text-muted-foreground text-xs">Margen estimado</dt>
                  <dd
                    :class="[
                      'font-semibold tabular-nums',
                      margenEstimado < 0 ? 'text-warning-foreground' : 'text-success-foreground',
                    ]"
                  >
                    {{ formatCurrency(margenEstimado) }}
                  </dd>
                </div>
              </template>
            </dl>

            <div
              v-if="hayPrecioEnCero || bajoCostoComponentes"
              role="status"
              class="border-warning-border bg-warning/70 text-warning-foreground flex items-start gap-2 rounded-md border p-2.5 text-xs"
            >
              <AlertTriangle class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>
                {{
                  hayPrecioEnCero
                    ? "La cotización está en $0.00. Verifica que sea intencional antes de guardar."
                    : "El total cotizado es menor al costo base de los componentes."
                }}
              </p>
            </div>
          </template>

          <!-- Resumen compacto de tiempo en agenda (Confirmar) -->
          <div
            v-else
            class="border-border bg-muted/40 flex items-center justify-between rounded-lg border p-3 text-xs"
          >
            <span class="text-muted-foreground">Tiempo estimado en agenda</span>
            <span class="text-foreground font-semibold tabular-nums">
              {{ formatTiempoLegible(acciones.minutosEstimados.value) }}
            </span>
          </div>

          <!-- Selector de fecha con disponibilidad en vivo -->
          <div class="space-y-2.5">
            <p id="accion-fecha-label" class="text-foreground text-sm font-medium">
              Fecha de entrega acordada
            </p>
            <DisponibilidadCalendar
              aria-labelledby="accion-fecha-label"
              v-model:mes-visible="acciones.disponibilidad.mesVisible.value"
              v-model:fecha-seleccionada="acciones.fechaElegida.value"
              :dias-disponibles="acciones.disponibilidad.diasDisponibles.value"
              :dias-deshabilitados="acciones.disponibilidad.diasDeshabilitados.value"
              :min-fecha="acciones.disponibilidad.minFecha.value"
              :cargando="acciones.disponibilidad.cargandoMes.value"
              class="mx-auto"
            />

            <!-- Error recuperable de red al cargar el mes -->
            <div
              v-if="acciones.disponibilidad.errorMes.value"
              role="alert"
              class="border-destructive/30 bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-2 rounded-md border p-2.5 text-xs"
            >
              <span>{{ acciones.disponibilidad.errorMes.value }}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                class="h-7 px-2 text-xs"
                @click="acciones.disponibilidad.recargar()"
              >
                Reintentar
              </Button>
            </div>

            <div class="text-sm">
              <p v-if="acciones.fechaElegida.value" class="text-foreground font-medium">
                {{ capitalizeFirst(formatDiaISO(acciones.fechaElegida.value)) }}
              </p>
              <p v-else class="text-muted-foreground text-xs">
                Elige un día disponible en el calendario.
              </p>

              <p
                v-if="acciones.disponibilidad.evaluando.value"
                role="status"
                aria-live="polite"
                class="text-muted-foreground mt-2 flex items-center gap-1.5 text-xs"
              >
                <Loader2 class="size-3.5 animate-spin" aria-hidden="true" />
                Validando capacidad del día…
              </p>

              <div
                v-else-if="acciones.disponibilidad.errorEvaluacion.value"
                role="alert"
                class="border-destructive/30 bg-destructive/10 text-destructive mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border p-2.5 text-xs"
              >
                <span>{{ acciones.disponibilidad.errorEvaluacion.value }}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  class="h-7 px-2 text-xs"
                  @click="acciones.disponibilidad.evaluarFecha(acciones.fechaElegida.value)"
                >
                  Reintentar
                </Button>
              </div>

              <div
                v-else-if="fechaNoDisponible"
                role="alert"
                class="border-destructive/30 bg-destructive/10 text-destructive mt-2 space-y-1.5 rounded-md border p-2.5 text-xs"
              >
                <p class="font-medium">Ese día ya no está disponible. Elige otro.</p>
                <ul v-if="motivosNoDisponible.length" class="list-disc pl-4">
                  <li v-for="motivo in motivosNoDisponible" :key="motivo">{{ motivo }}</li>
                </ul>
                <div v-if="sugerenciasDisponibles.length" class="flex flex-wrap gap-1.5 pt-1">
                  <button
                    v-for="sug in sugerenciasDisponibles"
                    :key="sug"
                    type="button"
                    class="border-border bg-card text-foreground hover:bg-accent focus-visible:ring-ring rounded border px-2 py-0.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2"
                    @click="seleccionarSugerencia(sug)"
                  >
                    {{ capitalizeFirst(formatDiaISO(sug)) }}
                  </button>
                </div>
              </div>

              <p
                v-else-if="cotizandoActivo && intentoCotizar && !acciones.fechaElegida.value"
                role="alert"
                class="text-destructive mt-2 text-xs"
              >
                Selecciona una fecha de entrega disponible antes de guardar.
              </p>
            </div>
          </div>

          <!-- Error persistente de API al guardar -->
          <div
            v-if="acciones.errorAccion.value"
            role="alert"
            class="border-destructive/30 bg-destructive/10 text-destructive rounded-md border p-2.5 text-xs font-medium"
          >
            {{ acciones.errorAccion.value }}
          </div>

          <!-- Confirmación inline antes de descartar cambios sin guardar -->
          <div
            v-if="confirmandoDescarte"
            role="alertdialog"
            aria-label="Confirmar descarte de cambios"
            class="border-warning-border bg-warning/70 text-warning-foreground space-y-2.5 rounded-lg border p-3 text-xs"
          >
            <p class="font-medium">Tienes cambios sin guardar. ¿Quieres descartarlos?</p>
            <div class="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                class="flex-1 text-xs"
                @click="confirmandoDescarte = false"
              >
                Seguir editando
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                class="flex-1 text-xs"
                @click="cerrarAccionForzado"
              >
                Descartar
              </Button>
            </div>
          </div>

          <div v-else class="border-border flex flex-col gap-2 border-t pt-4">
            <Button
              type="submit"
              class="bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta-hover w-full"
              :disabled="
                acciones.guardando.value ||
                disponibilidadOcupada ||
                (confirmandoActivo && fechaNoDisponible)
              "
            >
              <template v-if="cotizandoActivo">
                {{ acciones.guardando.value ? "Guardando cotización…" : "Guardar cotización" }}
              </template>
              <template v-else>
                {{ acciones.guardando.value ? "Confirmando…" : "Confirmar pedido" }}
              </template>
            </Button>
            <Button
              type="button"
              variant="outline"
              class="w-full"
              :disabled="acciones.guardando.value"
              @click="solicitarCerrarAccion"
            >
              Cancelar
            </Button>
          </div>
        </aside>
      </form>
    </div>
  </div>
</template>
