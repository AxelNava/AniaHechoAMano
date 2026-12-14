const MONTO_MAX_DOS_DECIMALES_RE = /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/;

/** Limpia una entrada monetaria permitiendo solo dígitos y hasta 2 decimales. */
export const sanitizarMontoDosDecimales = (raw: string): string => {
  const soloDigitosYPunto = raw.replace(/[^0-9.]/g, "");
  const primerPunto = soloDigitosYPunto.indexOf(".");
  if (primerPunto === -1) return soloDigitosYPunto;
  const enteros = soloDigitosYPunto.slice(0, primerPunto);
  const decimales = soloDigitosYPunto
    .slice(primerPunto + 1)
    .replace(/\./g, "")
    .slice(0, 2);
  return `${enteros}.${decimales}`;
};

/** Normaliza bordes incompletos al salir del campo (ej. `.5` → `0.5`, `12.` → `12`). */
export const normalizarMontoAlSalir = (raw: number | string | null | undefined): string => {
  if (raw === null || raw === undefined) return "";
  const texto = String(raw).trim();
  if (texto === "") return "";
  const limpio = sanitizarMontoDosDecimales(texto);
  if (limpio === "" || limpio === ".") return "";
  if (limpio.endsWith(".")) return limpio.slice(0, -1);
  if (limpio.startsWith(".")) return `0${limpio}`;
  return limpio;
};

/** Redondea un monto numérico a 2 decimales (útil para estimaciones o prefills). */
export const redondearMontoDosDecimales = (valor: number): number =>
  Math.round(valor * 100) / 100;

/** Convierte un texto monetario ya sanitizado a número finito ≥ 0, o `null` si está vacío/incompleto. */
export const parsearMontoDosDecimales = (raw: string): number | null => {
  const limpio = sanitizarMontoDosDecimales(raw);
  if (limpio === "" || limpio === ".") return null;
  const n = Number(limpio);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Valida que un monto sea finito, mayor o igual a 0 y con máximo 2 decimales. */
export const esMontoValidoDosDecimales = (valor: number | string | null | undefined): boolean => {
  if (valor === null || valor === undefined) return false;
  const texto = String(valor).trim();
  if (texto === "" || !MONTO_MAX_DOS_DECIMALES_RE.test(texto)) return false;
  const n = Number(texto);
  return Number.isFinite(n) && n >= 0;
};
