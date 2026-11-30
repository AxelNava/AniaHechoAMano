import { describe, expect, it } from "vitest";
import {
  MAXIMO_BYTES_IMAGEN,
  TIPOS_IMAGEN_PERMITIDOS,
  useImagenAdjunta,
} from "@/composables/chat/useImagenAdjunta";

// ────────────────────────────────────────────────────────────────────────────
// Adjuntar imagen en el compositor del chat (T18, S15): valida tipo y tamaño,
// la convierte a data-URI (contrato del backend, T13) y permite quitarla.
// ────────────────────────────────────────────────────────────────────────────

function archivo(nombre: string, tipo: string, bytes: number): File {
  return new File([new Uint8Array(bytes)], nombre, { type: tipo });
}

describe("useImagenAdjunta (T18)", () => {
  it("convierte una imagen válida a data-URI con su nombre para la vista previa", async () => {
    const { adjuntar, imagen, error } = useImagenAdjunta();

    const ok = await adjuntar(archivo("desayuno.png", "image/png", 16));

    expect(ok).toBe(true);
    expect(error.value).toBe("");
    expect(imagen.value?.nombre).toBe("desayuno.png");
    expect(imagen.value?.dataUri.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("rechaza un archivo que no es imagen sin adjuntarlo", async () => {
    const { adjuntar, imagen, error } = useImagenAdjunta();

    const ok = await adjuntar(archivo("notas.pdf", "application/pdf", 16));

    expect(ok).toBe(false);
    expect(imagen.value).toBeNull();
    expect(error.value).toBe("Solo puedes adjuntar imágenes JPG, PNG, WEBP o GIF.");
  });

  it("rechaza una imagen que supera el tamaño máximo", async () => {
    const { adjuntar, imagen, error } = useImagenAdjunta();

    const ok = await adjuntar(archivo("enorme.jpg", "image/jpeg", MAXIMO_BYTES_IMAGEN + 1));

    expect(ok).toBe(false);
    expect(imagen.value).toBeNull();
    expect(error.value).toBe("La imagen supera el máximo de 4 MB.");
  });

  it("quitar limpia la imagen y el error", async () => {
    const { adjuntar, quitar, imagen, error } = useImagenAdjunta();
    await adjuntar(archivo("a.webp", "image/webp", 8));

    quitar();

    expect(imagen.value).toBeNull();
    expect(error.value).toBe("");
  });

  it("acepta exactamente los tipos documentados", () => {
    expect(TIPOS_IMAGEN_PERMITIDOS).toEqual([
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
    ]);
  });
});
