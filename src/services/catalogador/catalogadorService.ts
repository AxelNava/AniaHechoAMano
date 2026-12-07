import { request } from "@/services/http/apiClient";
import type {
  BorradorCatalogacionDto,
  ConfirmarCatalogacionRequest,
  GenerarBorradorCatalogacionRequest,
  ResultadoConfirmacionCatalogacionDto,
} from "@/types/catalogador/catalogadorDto";

/**
 * Tiempo máximo para generación multimodal (imagen + audio + LLM en backend).
 * El backend usa 60s hacia el proveedor LLM; damos 90s de margen total.
 */
const TIMEOUT_GENERAR_BORRADOR_MS = 90_000;
const TIMEOUT_CONFIRMAR_MS = 30_000;

function crearSenalConTimeout(ms: number, signalExterno?: AbortSignal): AbortSignal | undefined {
  if (signalExterno) {
    return signalExterno;
  }
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

export const catalogadorService = {
  generarBorrador(
    payload: GenerarBorradorCatalogacionRequest,
    signal?: AbortSignal,
  ): Promise<BorradorCatalogacionDto> {
    return request<BorradorCatalogacionDto>("/admin/catalogador/borrador", {
      method: "POST",
      auth: "required",
      body: payload,
      signal: crearSenalConTimeout(TIMEOUT_GENERAR_BORRADOR_MS, signal),
    });
  },

  confirmarBorrador(
    payload: ConfirmarCatalogacionRequest,
    signal?: AbortSignal,
  ): Promise<ResultadoConfirmacionCatalogacionDto> {
    return request<ResultadoConfirmacionCatalogacionDto>("/admin/catalogador/confirmar", {
      method: "POST",
      auth: "required",
      body: payload,
      signal: crearSenalConTimeout(TIMEOUT_CONFIRMAR_MS, signal),
    });
  },
};
