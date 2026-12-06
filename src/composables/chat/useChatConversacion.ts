import { readonly, ref, shallowRef } from "vue";
import { ApiError } from "@/services/http/apiClient";
import {
  enviarMensajeBot,
  iniciarNuevaConversacion,
  listarConversacionesCliente,
  obtenerConversacionActiva,
  obtenerConversacionCliente,
  type ConversacionClienteResumen,
  type EstadoConversacionBot,
  type RangoPrecioDisponible,
  type RolMensajeBot,
} from "@/services/chat/botService";
import type { ImagenAdjunta } from "@/composables/chat/useImagenAdjunta";

export interface MensajeChatUi {
  id: string;
  rol: RolMensajeBot;
  texto: string;
  imagenDataUri?: string;
  imagenNombre?: string;
  rango?: RangoPrecioDisponible;
  derivarAAsesor?: boolean;
}

function mensajeErrorAmigable(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 401) {
      return "Tu sesión expiró. Inicia sesión de nuevo para usar el asistente.";
    }
    if (err.status === 429) {
      return "Enviaste muchos mensajes seguidos. Espera un momento e intenta de nuevo.";
    }
    return err.message;
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return "No pudimos comunicarnos con el asistente. Intenta de nuevo.";
}

export function useChatConversacion() {
  const mensajes = ref<MensajeChatUi[]>([]);
  const conversaciones = ref<ConversacionClienteResumen[]>([]);
  const conversacionId = shallowRef<string | null>(null);
  const estado = shallowRef<EstadoConversacionBot | null>(null);
  const enviando = shallowRef(false);
  const cargandoHistorial = shallowRef(false);
  const error = shallowRef("");

  async function cargarListaConversaciones(): Promise<void> {
    try {
      conversaciones.value = await listarConversacionesCliente();
    } catch {
      // No bloquear el chat si el listado falla temporalmente.
    }
  }

  async function cargarHistorial(): Promise<void> {
    cargandoHistorial.value = true;
    try {
      const [activa] = await Promise.all([
        obtenerConversacionActiva(),
        cargarListaConversaciones(),
      ]);
      conversacionId.value = activa.conversacion_id;
      estado.value = activa.estado;
      mensajes.value = activa.mensajes.map((m) => ({
        id: `hist-${m.id}`,
        rol: m.rol,
        texto: m.texto,
        derivarAAsesor: m.derivo_a_asesor,
      }));
    } catch {
      // Si el backend no responde al abrir el panel, no bloqueamos el estado vacío.
    } finally {
      cargandoHistorial.value = false;
    }
  }

  async function seleccionarConversacion(id: string): Promise<void> {
    if (!id || cargandoHistorial.value) return;
    error.value = "";
    cargandoHistorial.value = true;
    try {
      const detalle = await obtenerConversacionCliente(id);
      conversacionId.value = detalle.conversacion_id;
      estado.value = detalle.estado;
      mensajes.value = detalle.mensajes.map((m) => ({
        id: `hist-${m.id}`,
        rol: m.rol,
        texto: m.texto,
        derivarAAsesor: m.derivo_a_asesor,
      }));
    } catch (err) {
      error.value = mensajeErrorAmigable(err);
    } finally {
      cargandoHistorial.value = false;
    }
  }

  async function iniciarNuevoPedido(): Promise<boolean> {
    if (enviando.value || cargandoHistorial.value) return false;
    error.value = "";
    cargandoHistorial.value = true;
    try {
      const nueva = await iniciarNuevaConversacion();
      conversacionId.value = nueva.conversacion_id;
      estado.value = nueva.estado;
      mensajes.value = [];
      void cargarListaConversaciones();
      return true;
    } catch (err) {
      error.value = mensajeErrorAmigable(err);
      return false;
    } finally {
      cargandoHistorial.value = false;
    }
  }

  async function enviar(
    textoCrudo: string,
    imagen: ImagenAdjunta | null,
  ): Promise<boolean> {
    const texto = textoCrudo.trim();
    if ((!texto && !imagen) || enviando.value) {
      return false;
    }

    error.value = "";
    enviando.value = true;

    const mensajeCliente: MensajeChatUi = {
      id: `cli-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      rol: "CLIENTE",
      texto: texto || "Imagen de referencia",
      ...(imagen ? { imagenDataUri: imagen.dataUri, imagenNombre: imagen.nombre } : {}),
    };
    mensajes.value = [...mensajes.value, mensajeCliente];

    try {
      const respuesta = await enviarMensajeBot({
        ...(texto ? { mensaje: texto } : {}),
        ...(imagen ? { imagen: imagen.dataUri } : {}),
        ...(conversacionId.value ? { conversacion_id: conversacionId.value } : {}),
      });

      conversacionId.value = respuesta.conversacion_id;
      estado.value = respuesta.estado_conversacion;

      const rangoDisponible =
        respuesta.rango && respuesta.rango.disponible ? respuesta.rango : undefined;

      mensajes.value = [
        ...mensajes.value,
        {
          id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          rol: "BOT",
          texto: respuesta.mensaje,
          ...(rangoDisponible ? { rango: rangoDisponible } : {}),
          derivarAAsesor: respuesta.derivar_a_asesor,
        },
      ];
      void cargarListaConversaciones();
      return true;
    } catch (err) {
      error.value = mensajeErrorAmigable(err);
      return false;
    } finally {
      enviando.value = false;
    }
  }

  return {
    mensajes: readonly(mensajes),
    conversaciones: readonly(conversaciones),
    conversacionId: readonly(conversacionId),
    estado: readonly(estado),
    enviando: readonly(enviando),
    cargandoHistorial: readonly(cargandoHistorial),
    error: readonly(error),
    cargarHistorial,
    cargarListaConversaciones,
    seleccionarConversacion,
    iniciarNuevoPedido,
    enviar,
  };
}
