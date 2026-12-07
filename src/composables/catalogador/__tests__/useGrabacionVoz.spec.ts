import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";
import { MAXIMO_BYTES_AUDIO, useGrabacionVoz } from "@/composables/catalogador/useGrabacionVoz";

describe("useGrabacionVoz", () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => "blob:audio-preview");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it("acepta un archivo de audio válido y genera data-URI y previewUrl", async () => {
    const scope = effectScope();
    const api = scope.run(() => useGrabacionVoz())!;

    const archivo = new File(["audio-bytes"], "nota.mp3", { type: "audio/mpeg" });
    const ok = await api.seleccionarArchivoAudio(archivo);

    expect(ok).toBe(true);
    expect(api.error.value).toBe("");
    expect(api.audio.value?.nombre).toBe("nota.mp3");
    expect(api.audio.value?.origen).toBe("archivo");
    expect(api.audio.value?.dataUri.startsWith("data:audio/")).toBe(true);
    expect(api.audio.value?.previewUrl).toBe("blob:audio-preview");

    scope.stop();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:audio-preview");
  });

  it("rechaza archivos que no son de audio o superan el tamaño máximo", async () => {
    const scope = effectScope();
    const api = scope.run(() => useGrabacionVoz())!;

    const noAudio = new File(["hola"], "documento.pdf", { type: "application/pdf" });
    expect(await api.seleccionarArchivoAudio(noAudio)).toBe(false);
    expect(api.error.value).toContain("Solo puedes adjuntar archivos de audio");

    const grande = new File(["a"], "largo.wav", { type: "audio/wav" });
    Object.defineProperty(grande, "size", { value: MAXIMO_BYTES_AUDIO + 1 });
    expect(await api.seleccionarArchivoAudio(grande)).toBe(false);
    expect(api.error.value).toContain("supera el máximo de 7 MB");

    scope.stop();
  });

  it("muestra un error claro cuando el usuario deniega permiso de micrófono", async () => {
    const scope = effectScope();
    const getUserMediaMock = vi.fn().mockRejectedValue(
      Object.assign(new Error("Permission denied"), { name: "NotAllowedError" }),
    );
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: getUserMediaMock },
    });
    vi.stubGlobal("MediaRecorder", class MockRecorder {});

    const api = scope.run(() => useGrabacionVoz())!;
    const ok = await api.iniciarGrabacion();

    expect(ok).toBe(false);
    expect(api.grabando.value).toBe(false);
    expect(api.error.value).toContain("No diste permiso para usar el micrófono");

    scope.stop();
    vi.unstubAllGlobals();
  });
});
