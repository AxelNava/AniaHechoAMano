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
