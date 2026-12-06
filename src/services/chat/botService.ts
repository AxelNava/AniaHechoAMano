import { request } from "@/services/http/apiClient";

export type EstadoConversacionBot = "ACTIVA" | "HANDOFF" | "CERRADA";
export type RolMensajeBot = "CLIENTE" | "BOT";

export interface RangoPrecioDisponible {
  disponible: true;
  precio_minimo: number;
  precio_maximo: number;
  moneda: string;
  aproximado: true;
  fuente: string;
  analogos_usados: number;
}

export interface RangoPrecioNoDisponible {
  disponible: false;
  motivo: string;
  analogos_encontrados: number;
  accion: string;
}

export type ResultadoRangoBot = RangoPrecioDisponible | RangoPrecioNoDisponible;

export interface EnviarMensajeBotPayload {
  mensaje?: string;
  imagen?: string;
  conversacion_id?: string;
}

export interface RespuestaMensajeBot {
  conversacion_id: string;
  estado_conversacion: EstadoConversacionBot;
  mensaje: string;
  rango?: ResultadoRangoBot;
  herramientas_usadas: string[];
  derivar_a_asesor: boolean;
}

export interface MensajeHistorialBot {
  id: number;
  rol: RolMensajeBot;
  texto: string;
  derivo_a_asesor: boolean;
  creado_en: string;
}

export interface ConversacionActivaBot {
  conversacion_id: string | null;
  estado: EstadoConversacionBot | null;
  mensajes: MensajeHistorialBot[];
}

export interface ConversacionClienteResumen {
  id: string;
  estado: EstadoConversacionBot;
  titulo: string;
  iniciado_en: string;
  cerrado_en: string | null;
  ultimo_mensaje: string | null;
  ultimo_mensaje_en: string | null;
  total_mensajes: number;
}

export interface ConversacionAdminResumen {
  id: string;
  cliente_id: number;
  cliente_nombre: string;
  estado: EstadoConversacionBot;
  iniciado_en: string;
  ultimo_mensaje: string | null;
  ultimo_mensaje_en: string | null;
}

export interface ConversacionAdminDetalle {
  id: string;
  cliente_id: number;
  cliente_nombre: string;
  cliente_telefono: string | null;
  estado: EstadoConversacionBot;
  iniciado_en: string;
  cerrado_en: string | null;
  mensajes: MensajeHistorialBot[];
}

export function enviarMensajeBot(
  payload: EnviarMensajeBotPayload,
): Promise<RespuestaMensajeBot> {
  return request<RespuestaMensajeBot>("/bot/mensajes", {
    method: "POST",
    body: payload,
    auth: "required",
  });
}

export function obtenerConversacionActiva(): Promise<ConversacionActivaBot> {
  return request<ConversacionActivaBot>("/bot/conversacion-activa", {
    method: "GET",
    auth: "required",
  });
}

export function listarConversacionesCliente(): Promise<ConversacionClienteResumen[]> {
  return request<ConversacionClienteResumen[]>("/bot/conversaciones", {
    method: "GET",
    auth: "required",
  });
}

export function obtenerConversacionCliente(
  conversacionId: string,
): Promise<ConversacionActivaBot> {
  return request<ConversacionActivaBot>(
    `/bot/conversaciones/${encodeURIComponent(conversacionId)}`,
    {
      method: "GET",
      auth: "required",
    },
  );
}

export function iniciarNuevaConversacion(): Promise<ConversacionActivaBot> {
  return request<ConversacionActivaBot>("/bot/conversaciones/nueva", {
    method: "POST",
    auth: "required",
  });
}

export function listarConversacionesAdmin(
  estado?: EstadoConversacionBot,
): Promise<ConversacionAdminResumen[]> {
  const qs = estado ? `?estado=${encodeURIComponent(estado)}` : "";
  return request<ConversacionAdminResumen[]>(`/bot/admin/conversaciones${qs}`, {
    method: "GET",
    auth: "required",
  });
}

export function obtenerConversacionAdmin(id: string): Promise<ConversacionAdminDetalle> {
  return request<ConversacionAdminDetalle>(`/bot/admin/conversaciones/${encodeURIComponent(id)}`, {
    method: "GET",
    auth: "required",
  });
}

export function cerrarConversacionAdmin(
  id: string,
): Promise<{ id: string; estado: EstadoConversacionBot }> {
  return request<{ id: string; estado: EstadoConversacionBot }>(
    `/bot/admin/conversaciones/${encodeURIComponent(id)}/cerrar`,
    {
      method: "PATCH",
      auth: "required",
    },
  );
}
