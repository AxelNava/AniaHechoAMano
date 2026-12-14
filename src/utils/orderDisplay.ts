import type { RouteLocationRaw } from "vue-router";
import {
  getProductImageBinaryUrl,
  resolveProductImageUrl,
} from "@/services/products/productApi";
import type { PedidoHistorialListItemDto } from "@/types/orders/orderHistoryDto";

/** Helpers de presentación compartidos por las vistas/tablas de pedidos. */

export const ESTADO_LABELS: Record<string, string> = {
  COTIZANDO: "Cotizando",
  PENDIENTE_CONFIRMACION: "Pendiente de confirmación",
  ESPERANDO_ANTICIPO: "Esperando anticipo",
  CONFIRMADO: "Confirmado",
  EN_PROCESO: "En proceso",
  TERMINADO: "Terminado",
  ENTREGADO: "Entregado",
  CANCELADO: "Cancelado",
};

export const getEstadoLabel = (estado: string): string => ESTADO_LABELS[estado] ?? estado;

export const ESTADO_DESCRIPTIONS: Record<string, string> = {
  COTIZANDO:
    "Solicitud personalizada enviada por el cliente. Requiere respuesta de Ania con precio y fecha estimada.",
  PENDIENTE_CONFIRMACION:
    "Pedido de catálogo con datos completos. Solo falta que Ania confirme disponibilidad y apruebe la fecha.",
  ESPERANDO_ANTICIPO:
    "Pedido aprobado por Ania. Se espera el anticipo del cliente para comenzar producción.",
  CONFIRMADO: "Anticipo recibido y fecha acordada. Listo para pasar a producción.",
  EN_PROCESO: "El pedido está actualmente en elaboración en el taller.",
  TERMINADO: "Elaboración terminada. Listo para coordinar la entrega con el cliente.",
  ENTREGADO: "Pedido entregado al cliente.",
  CANCELADO: "Pedido cancelado; no requiere seguimiento.",
};

export const RETRASADO_DESCRIPTION =
  "La fecha de entrega acordada ya pasó y el pedido todavía no está marcado como entregado.";

export const getEstadoDescription = (estado: string): string =>
  ESTADO_DESCRIPTIONS[estado] ?? `Estado actual del pedido: ${getEstadoLabel(estado)}.`;

export const getEntregaDescription = (
  pedido: Pick<
    PedidoHistorialListItemDto,
    "fecha_entrega_acordada" | "fecha_entrega_solicitada" | "estado"
  >,
): string => {
  if (pedido.fecha_entrega_acordada) {
    return "Fecha de entrega acordada con el cliente.";
  }
  if (pedido.estado === "COTIZANDO") {
    return "Aún sin fecha de entrega: el cliente pidió una personalización y primero requiere respuesta y cotización de Ania.";
  }
  if (pedido.fecha_entrega_solicitada) {
    return "El cliente eligió esta fecha deseada al enviar su pedido de catálogo. Solo falta que Ania confirme disponibilidad.";
  }
  return "Falta que Ania confirme la fecha de entrega con el cliente.";
};

// Los estados usan tokens semánticos con soporte de modo oscuro para comunicar
// el avance del pedido sin perder contraste ni romper la paleta de DESIGN.md.
const ESTADO_COLORS: Record<string, string> = {
  COTIZANDO: "bg-warning text-warning-foreground ring-warning-border",
  PENDIENTE_CONFIRMACION: "bg-warning text-warning-foreground ring-warning-border",
  ESPERANDO_ANTICIPO: "bg-warning text-warning-foreground ring-warning-border",
  CONFIRMADO: "bg-brand-surface text-brand-ink ring-brand-border",
  EN_PROCESO: "bg-brand-surface text-brand-ink ring-brand-border",
  TERMINADO: "bg-success text-success-foreground ring-success-border",
  ENTREGADO: "bg-success text-success-foreground ring-success-border",
  CANCELADO:
    "bg-destructive/10 text-destructive ring-destructive/25 dark:bg-destructive/20 dark:text-destructive-foreground dark:ring-destructive/40",
};

export const isTerminalOrderStatus = (estado: string): boolean =>
  estado === "ENTREGADO" || estado === "CANCELADO";

export const getOrderDetailRoute = (
  pedido: Pick<PedidoHistorialListItemDto, "id" | "producto_id">,
): RouteLocationRaw =>
  pedido.producto_id !== null
    ? {
        name: "admin-product-order-detail",
        params: { id: pedido.producto_id, pedidoId: pedido.id },
      }
    : { name: "admin-order-detail", params: { pedidoId: pedido.id } };

export const getEstadoColor = (estado: string): string =>
  ESTADO_COLORS[estado] ?? "bg-muted text-muted-foreground ring-border";

export const formatCurrency = (amount: number | null | undefined): string => {
  if (amount === null || amount === undefined) return "—";
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(
    Number(amount),
  );
};

export interface AnticipoResumen {
  label: string;
  tone: "paid" | "partial" | "pending";
}

export const getAnticipoResumen = (
  pedido: Pick<PedidoHistorialListItemDto, "precio_final_total" | "anticipo_pagado" | "estado">,
): AnticipoResumen | null => {
  const anticipo = Number(pedido.anticipo_pagado ?? 0);
  const total =
    pedido.precio_final_total !== null && pedido.precio_final_total !== undefined
      ? Number(pedido.precio_final_total)
      : null;

  if (total !== null && total > 0 && anticipo >= total) {
    return { label: "Liquidado", tone: "paid" };
  }
  if (anticipo > 0) {
    return { label: `Anticipo: ${formatCurrency(anticipo)}`, tone: "partial" };
  }
  if (pedido.estado === "ESPERANDO_ANTICIPO") {
    return { label: "Sin anticipo", tone: "pending" };
  }
  return null;
};

const DATE_ONLY_OR_MIDNIGHT_UTC = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.000)?Z)?$/;

/**
 * Parsea fechas de entrega normalizando cadenas solo-fecha ("YYYY-MM-DD") o
 * medianoche UTC ("YYYY-MM-DDT00:00:00.000Z") a medianoche local, evitando el
 * desfase de un día hacia atrás en zonas horarias negativas (es-MX / UTC-6).
 */
export const parseOrderDate = (fecha: string): Date => {
  const match = DATE_ONLY_OR_MIDNIGHT_UTC.exec(fecha.trim());
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  return new Date(fecha);
};

export const formatDate = (date: string): string =>
  parseOrderDate(date).toLocaleDateString("es-MX", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

export const formatDateLong = (date: string): string =>
  parseOrderDate(date).toLocaleDateString("es-MX", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

/**
 * Formatea un día ISO corto ("YYYY-MM-DD") en formato largo local. Fuerza la
 * hora local ("T00:00:00") para evitar el desfase de un día que produce
 * `new Date("YYYY-MM-DD")` (interpretado como UTC) en zonas horarias negativas.
 */
export const formatDiaISO = (dia: string): string =>
  new Date(`${dia}T00:00:00`).toLocaleDateString("es-MX", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

export const getClienteNombre = (pedido: PedidoHistorialListItemDto): string =>
  pedido.cliente?.nombre || pedido.cliente_nombre || `Cliente #${pedido.cliente_id}`;

/** Días entre hoy y la fecha de entrega (negativo si ya pasó). */
export const getDiasParaEntrega = (fecha: string): number => {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const entrega = parseOrderDate(fecha);
  entrega.setHours(0, 0, 0, 0);
  return Math.round((entrega.getTime() - hoy.getTime()) / 86_400_000);
};

export const getEntregaTexto = (fecha: string): string => {
  const dias = getDiasParaEntrega(fecha);
  if (dias === 0) return "Es hoy";
  if (dias === 1) return "Es mañana";
  if (dias > 1) return `Faltan ${dias} días`;
  if (dias === -1) return "Fue ayer";
  return `Hace ${Math.abs(dias)} días`;
};

/**
 * Texto de reemplazo cuando el pedido aún no tiene `fecha_entrega_acordada`
 * (COTIZANDO → "Por cotizar"; PENDIENTE_CONFIRMACION y demás → "Por confirmar").
 */
export const getEntregaPendienteTexto = (estado: string): string =>
  estado === "COTIZANDO" ? "Por cotizar" : "Por confirmar";

/**
 * Imagen representativa del pedido: la foto propia del pedido si existe; si no,
 * la portada del producto servida por el endpoint binario (igual que en el
 * resto de la app, donde el campo `url` no es directamente cargable).
 */
export const getPedidoImagenUrl = (pedido: PedidoHistorialListItemDto): string => {
  if (pedido.imagen_referencia_url) {
    return resolveProductImageUrl(pedido.imagen_referencia_url);
  }
  if (pedido.producto_id !== null && pedido.imagen_producto_id !== null) {
    return getProductImageBinaryUrl(pedido.producto_id, pedido.imagen_producto_id);
  }
  return "";
};

/** True cuando la imagen mostrada es la portada del producto, no una foto del pedido. */
export const getPedidoEsTemplate = (pedido: PedidoHistorialListItemDto): boolean =>
  !pedido.imagen_referencia_url &&
  pedido.producto_id !== null &&
  pedido.imagen_producto_id !== null;

/** Clave de mes "YYYY-MM" para agrupar. */
export const getMonthKey = (fecha: string): string => {
  const d = parseOrderDate(fecha);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** Capitaliza solo la primera letra sin alterar preposiciones en español ("de"). */
export const capitalizeFirst = (text: string): string =>
  text ? text.charAt(0).toUpperCase() + text.slice(1) : "";

/** Etiqueta de mes capitalizada, p. ej. "Junio 2026". */
export const getMonthLabel = (fecha: string): string => {
  const label = parseOrderDate(fecha).toLocaleDateString("es-MX", {
    month: "long",
    year: "numeric",
  });
  return capitalizeFirst(label);
};
