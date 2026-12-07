import { computed, onScopeDispose, readonly, shallowRef } from "vue";
import { formatearDuracionSegundos } from "@/utils/catalogadorCosteo";

/**
 * Tope en bytes de archivo de audio (~7 MB binarios ≈ 9.3 MB en base64),
 * dejando margen respecto al tope de 10 MB de data-URI del backend.
 */
export const MAXIMO_BYTES_AUDIO = 7 * 1024 * 1024;
export const MAXIMO_CARACTERES_AUDIO = 10 * 1024 * 1024;
export const MAXIMO_SEGUNDOS_GRABACION = 240;

const MIME_PREFERIDOS = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/ogg",
] as const;

export interface AudioAdjunto {
  nombre: string;
  dataUri: string;
  previewUrl: string;
  duracionSegundos?: number;
  origen: "grabacion" | "archivo";
}

function leerBlobComoDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result));
    lector.onerror = () => reject(lector.error ?? new Error("Error leyendo audio"));
    lector.readAsDataURL(blob);
  });
}

function seleccionarMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return undefined;
  }
  return MIME_PREFERIDOS.find((mime) => MediaRecorder.isTypeSupported(mime));
}

function mapearErrorMicrofono(err: unknown): string {
  const nombre = err instanceof Error ? err.name : "";
  if (nombre === "NotAllowedError" || nombre === "PermissionDeniedError") {
    return "No diste permiso para usar el micrófono. Habilítalo en tu navegador o adjunta un archivo de audio.";
  }
  if (nombre === "NotFoundError" || nombre === "DevicesNotFoundError") {
    return "No encontramos un micrófono disponible en este dispositivo. Puedes adjuntar un archivo de audio.";
  }
  if (nombre === "NotReadableError") {
    return "El micrófono está siendo usado por otra aplicación.";
  }
  return "No pudimos iniciar la grabación de voz. Intenta de nuevo o adjunta un archivo de audio.";
}

export function useGrabacionVoz() {
  const grabando = shallowRef(false);
  const procesando = shallowRef(false);
  const duracionSegundos = shallowRef(0);
  const audio = shallowRef<AudioAdjunto | null>(null);
  const error = shallowRef("");

  let mediaRecorder: MediaRecorder | null = null;
  let mediaStream: MediaStream | null = null;
  let chunks: Blob[] = [];
  let timerId: ReturnType<typeof setInterval> | null = null;
  let cancelado = false;

  const soportaGrabacion = computed(
    () =>
      typeof navigator !== "undefined" &&
      typeof navigator.mediaDevices?.getUserMedia === "function" &&
      typeof MediaRecorder !== "undefined",
  );

  function revocarPreviewActual(): void {
    if (audio.value?.previewUrl) {
      URL.revokeObjectURL(audio.value.previewUrl);
    }
  }

  function detenerTimer(): void {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function liberarStream(): void {
    if (mediaStream) {
      for (const track of mediaStream.getTracks()) {
        track.stop();
      }
      mediaStream = null;
    }
    mediaRecorder = null;
  }

  function limpiarAudio(): void {
    revocarPreviewActual();
    audio.value = null;
    error.value = "";
  }

  async function iniciarGrabacion(): Promise<boolean> {
    error.value = "";
    if (!soportaGrabacion.value) {
      error.value =
        "Tu navegador no soporta grabación de voz directa. Puedes adjuntar un archivo de audio.";
      return false;
    }
    if (grabando.value) {
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStream = stream;
      chunks = [];
      cancelado = false;
      duracionSegundos.value = 0;

      const mimeType = seleccionarMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorder = recorder;

      recorder.ondataavailable = (evento) => {
        if (evento.data && evento.data.size > 0) {
          chunks.push(evento.data);
        }
      };

      recorder.onerror = () => {
        detenerTimer();
        liberarStream();
        grabando.value = false;
        error.value = "Ocurrió un error durante la grabación de voz.";
      };

      recorder.onstop = async () => {
        detenerTimer();
        const duracionFinal = duracionSegundos.value;
        const tipoFinal = recorder.mimeType || mimeType || "audio/webm";
        const partes = [...chunks];
        chunks = [];
        liberarStream();
        grabando.value = false;

        if (cancelado || partes.length === 0) {
          return;
        }

        procesando.value = true;
        try {
          const blob = new Blob(partes, { type: tipoFinal });
          if (blob.size > MAXIMO_BYTES_AUDIO) {
            error.value = "La nota de voz supera el límite de 7 MB. Graba un mensaje más breve.";
            return;
          }

          const dataUri = await leerBlobComoDataUri(blob);
          if (!dataUri.toLowerCase().startsWith("data:audio/")) {
            error.value = "El formato de audio grabado no es compatible.";
            return;
          }
          if (dataUri.length > MAXIMO_CARACTERES_AUDIO) {
            error.value = "La nota de voz supera el tamaño máximo permitido por el servidor.";
            return;
          }

          revocarPreviewActual();
          const previewUrl = URL.createObjectURL(blob);
          audio.value = {
            nombre: `Nota de voz (${formatearDuracionSegundos(duracionFinal)})`,
            dataUri,
            previewUrl,
            duracionSegundos: duracionFinal,
            origen: "grabacion",
          };
        } catch {
          error.value = "No pudimos procesar la nota de voz grabada.";
        } finally {
          procesando.value = false;
        }
      };

      recorder.start();
      grabando.value = true;
      timerId = setInterval(() => {
        duracionSegundos.value += 1;
        if (duracionSegundos.value >= MAXIMO_SEGUNDOS_GRABACION) {
          detenerGrabacion();
        }
      }, 1000);

      return true;
    } catch (err) {
      detenerTimer();
      liberarStream();
      grabando.value = false;
      error.value = mapearErrorMicrofono(err);
      return false;
    }
  }

  function detenerGrabacion(): void {
    if (!mediaRecorder || mediaRecorder.state === "inactive") {
      return;
    }
    cancelado = false;
    mediaRecorder.stop();
  }

  function cancelarGrabacion(): void {
    detenerTimer();
    cancelado = true;
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
    } else {
      liberarStream();
      grabando.value = false;
    }
    duracionSegundos.value = 0;
  }

  async function seleccionarArchivoAudio(archivo: File): Promise<boolean> {
    error.value = "";

    const tipo = archivo.type.toLowerCase();
    const esAudioValido =
      tipo.startsWith("audio/") ||
      /\.(mp3|wav|ogg|m4a|webm|aac|flac|opus)$/i.test(archivo.name);

    if (!esAudioValido) {
      error.value = "Solo puedes adjuntar archivos de audio (MP3, WAV, M4A, OGG o WEBM).";
      return false;
    }

    if (archivo.size > MAXIMO_BYTES_AUDIO) {
      error.value = "El archivo de audio supera el máximo de 7 MB.";
      return false;
    }

    procesando.value = true;
    try {
      let blobParaLeer: Blob = archivo;
      if (!tipo.startsWith("audio/")) {
        blobParaLeer = new Blob([archivo], { type: "audio/mpeg" });
      }

      const dataUri = await leerBlobComoDataUri(blobParaLeer);
      if (!dataUri.toLowerCase().startsWith("data:audio/")) {
        error.value = "No pudimos identificar el formato del archivo de audio.";
        return false;
      }
      if (dataUri.length > MAXIMO_CARACTERES_AUDIO) {
        error.value = "El archivo de audio supera el tamaño máximo permitido.";
        return false;
      }

      revocarPreviewActual();
      const previewUrl = URL.createObjectURL(blobParaLeer);
      audio.value = {
        nombre: archivo.name,
        dataUri,
        previewUrl,
        origen: "archivo",
      };
      return true;
    } catch {
      error.value = "No pudimos leer el archivo de audio. Intenta con otro.";
      return false;
    } finally {
      procesando.value = false;
    }
  }

  onScopeDispose(() => {
    cancelarGrabacion();
    revocarPreviewActual();
  });

  return {
    soportaGrabacion,
    grabando: readonly(grabando),
    procesando: readonly(procesando),
    duracionSegundos: readonly(duracionSegundos),
    audio: readonly(audio),
    error: readonly(error),
    iniciarGrabacion,
    detenerGrabacion,
    cancelarGrabacion,
    seleccionarArchivoAudio,
    limpiarAudio,
  };
}
