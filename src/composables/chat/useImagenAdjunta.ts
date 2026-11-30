import { readonly, shallowRef } from "vue";

// ────────────────────────────────────────────────────────────────────────────
// Imagen adjunta del compositor del chat (T18, S15).
//
// El backend recibe la imagen como data-URI (contrato de T13: las GPUs del
// modelo son remotas y no alcanzan URLs locales). El backend acepta hasta
// ~6 MB de texto base64; 4 MB de archivo (~5,4 MB en base64) deja margen.
// ────────────────────────────────────────────────────────────────────────────

export const MAXIMO_BYTES_IMAGEN = 4 * 1024 * 1024;

export const TIPOS_IMAGEN_PERMITIDOS = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

export const MENSAJE_TIPO_INVALIDO = "Solo puedes adjuntar imágenes JPG, PNG, WEBP o GIF.";
export const MENSAJE_TAMANO_EXCEDIDO = "La imagen supera el máximo de 4 MB.";
export const MENSAJE_LECTURA_FALLIDA = "No pudimos leer la imagen. Intenta con otra.";

export interface ImagenAdjunta {
  nombre: string;
  dataUri: string;
}

function leerComoDataUri(archivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result));
    lector.onerror = () => reject(lector.error);
    lector.readAsDataURL(archivo);
  });
}

export function useImagenAdjunta() {
  const imagen = shallowRef<ImagenAdjunta | null>(null);
  const error = shallowRef("");

  async function adjuntar(archivo: File): Promise<boolean> {
    error.value = "";

    if (!(TIPOS_IMAGEN_PERMITIDOS as readonly string[]).includes(archivo.type)) {
      imagen.value = null;
      error.value = MENSAJE_TIPO_INVALIDO;
      return false;
    }

    if (archivo.size > MAXIMO_BYTES_IMAGEN) {
      imagen.value = null;
      error.value = MENSAJE_TAMANO_EXCEDIDO;
      return false;
    }

    try {
      const dataUri = await leerComoDataUri(archivo);
      imagen.value = { nombre: archivo.name, dataUri };
      return true;
    } catch {
      imagen.value = null;
      error.value = MENSAJE_LECTURA_FALLIDA;
      return false;
    }
  }

  function quitar(): void {
    imagen.value = null;
    error.value = "";
  }

  return { imagen: readonly(imagen), error: readonly(error), adjuntar, quitar };
}
