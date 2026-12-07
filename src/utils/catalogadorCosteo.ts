import type {
  ComponenteBorradorDto,
  ResumenCosteoBorradorDto,
  TipoComponenteCatalogacion,
  TipoTiempoCatalogacion,
} from "@/types/catalogador/catalogadorDto";

export const MARGEN_POR_DEFECTO_PORCENTAJE = 100;
export const UMBRAL_ANTICIPO_PRECIO_MXN = 100;
export const UMBRAL_ANTICIPO_MINUTOS = 240;

export const ETIQUETAS_TIPO_COMPONENTE: Record<TipoComponenteCatalogacion, string> = {
  MATERIAL: "Material",
  ELEMENTO_ELABORADO: "Elemento elaborado",
  SERVICIO: "Servicio",
};

export const ETIQUETAS_TIPO_TIEMPO: Record<TipoTiempoCatalogacion, string> = {
  OBTENCION_PROVEEDOR: "Obtención con proveedor",
  ELABORACION_MANUAL: "Elaboración manual",
  DISENO: "Diseño",
};

function redondearDosDecimales(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

/**
 * Recalcula en cliente el resumen de costeo con la misma aritmética determinista
 * del backend (`costeo-borrador.ts`) para reflejar ediciones manuales al instante.
 */
export function calcularResumenCosteoLocal(
  componentes: readonly ComponenteBorradorDto[],
  margenPorcentaje: number | null | undefined,
  advertenciasBase: readonly string[] = [],
): ResumenCosteoBorradorDto {
  const advertencias: string[] = [...advertenciasBase];

  let costoTotal = 0;
  let minutosTotales = 0;

  for (const componente of componentes) {
    const cantidad = Number.isFinite(componente.cantidad) ? Math.max(0, componente.cantidad) : 0;
    const costoUnitario = Number.isFinite(componente.costo_unitario_estimado)
      ? Math.max(0, componente.costo_unitario_estimado)
      : 0;

    costoTotal += cantidad * costoUnitario;

    if (
      typeof componente.minutos_estimados === "number" &&
      Number.isFinite(componente.minutos_estimados) &&
      componente.minutos_estimados > 0
    ) {
      minutosTotales += Math.round(componente.minutos_estimados);
    }

    if (costoUnitario === 0) {
      advertencias.push(
        `El componente "${componente.nombre || "Sin nombre"}" tiene costo unitario 0; verifícalo antes de confirmar.`,
      );
    }
  }

  const costoRedondeado = redondearDosDecimales(costoTotal);
  const tieneMargen =
    typeof margenPorcentaje === "number" &&
    Number.isFinite(margenPorcentaje) &&
    margenPorcentaje >= 0;

  const margenAplicado = tieneMargen
    ? redondearDosDecimales(margenPorcentaje)
    : MARGEN_POR_DEFECTO_PORCENTAJE;

  const precioSugerido = redondearDosDecimales(costoRedondeado * (1 + margenAplicado / 100));

  return {
    costo_total_estimado: costoRedondeado,
    minutos_totales_estimados: minutosTotales,
    margen_aplicado_porcentaje: margenAplicado,
    precio_sugerido: precioSugerido,
    advertencias: [...new Set(advertencias)],
  };
}

export function evaluarRequiereAnticipoLocal(
  precioSugerido: number,
  minutosTotales: number,
): boolean {
  return (
    precioSugerido > UMBRAL_ANTICIPO_PRECIO_MXN || minutosTotales > UMBRAL_ANTICIPO_MINUTOS
  );
}

export function formatearMonedaMxn(monto: number): string {
  const valor = Number.isFinite(monto) ? monto : 0;
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valor);
}

export function formatearDuracionSegundos(segundos: number): string {
  const total = Math.max(0, Math.floor(segundos));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatearMinutos(minutos: number): string {
  const total = Math.max(0, Math.round(minutos));
  if (total < 60) {
    return `${total} min`;
  }
  const horas = Math.floor(total / 60);
  const resto = total % 60;
  return resto > 0 ? `${horas} h ${resto} min` : `${horas} h`;
}
