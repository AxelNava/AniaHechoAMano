import { computed, onMounted, readonly, shallowRef, toValue, watch } from "vue";
import type { MaybeRefOrGetter } from "vue";
import { useDraggable, useWindowSize } from "@vueuse/core";

// ────────────────────────────────────────────────────────────────────────────
// Posición de la burbuja del chat (T8, S9).
//
// La posición vive en localStorage (preferencia del dispositivo, igual que el
// resto de claves `ania_*`) y SIEMPRE se limita al viewport: al restaurar, al
// arrastrar y cuando cambia el tamaño de la ventana. Un cambio de ventana no
// reescribe la preferencia guardada; sólo el arrastre del usuario la persiste.
// ────────────────────────────────────────────────────────────────────────────

export const CLAVE_POSICION_BURBUJA = "ania_chat_burbuja_posicion";

/** Diámetro de la burbuja (`h-14 w-14` en `ChatBubble.vue`). */
export const TAMANO_BURBUJA = 56;

/** Separación mínima entre la burbuja y el borde del viewport. */
export const MARGEN_BURBUJA = 16;

export interface PosicionBurbuja {
  x: number;
  y: number;
}

export interface LimitesBurbuja {
  ancho: number;
  alto: number;
  anchoElemento?: number;
  altoElemento?: number;
  margen?: number;
}

export interface UseChatBubblePositionOptions {
  /** Elemento que se posiciona y se mide para limitar el arrastre. */
  contenedor: MaybeRefOrGetter<HTMLElement | null>;
  /** Elemento que inicia el arrastre; por defecto el contenedor. */
  asa?: MaybeRefOrGetter<HTMLElement | null>;
}

const almacenLocal = (): Storage | null =>
  typeof window === "undefined" ? null : window.localStorage;

function medir(valor: number | undefined): number {
  return valor !== undefined && Number.isFinite(valor) && valor > 0 ? valor : TAMANO_BURBUJA;
}

function limitarEje(valor: number, total: number, elemento: number, margen: number): number {
  const maximo = Math.max(margen, total - elemento - margen);
  const seguro = Number.isFinite(valor) ? valor : margen;
  return Math.round(Math.min(Math.max(seguro, margen), maximo));
}

/** Recorta una posición para que la burbuja quede completamente dentro del viewport. */
export function limitarPosicionBurbuja(
  posicion: PosicionBurbuja,
  limites: LimitesBurbuja,
): PosicionBurbuja {
  const margen = limites.margen ?? MARGEN_BURBUJA;
  const ancho = medir(limites.anchoElemento);
  const alto = medir(limites.altoElemento);

  return {
    x: limitarEje(posicion.x, limites.ancho, ancho, margen),
    y: limitarEje(posicion.y, limites.alto, alto, margen),
  };
}

/** Esquina inferior derecha: el sitio habitual de una burbuja de chat. */
export function posicionPorDefectoBurbuja(limites: LimitesBurbuja): PosicionBurbuja {
  const margen = limites.margen ?? MARGEN_BURBUJA;

  return limitarPosicionBurbuja(
    {
      x: limites.ancho - medir(limites.anchoElemento) - margen,
      y: limites.alto - medir(limites.altoElemento) - margen,
    },
    limites,
  );
}

export function leerPosicionBurbuja(almacen: Storage | null = almacenLocal()): PosicionBurbuja | null {
  try {
    const crudo = almacen?.getItem(CLAVE_POSICION_BURBUJA);
    if (!crudo) return null;

    const datos: unknown = JSON.parse(crudo);
    if (typeof datos !== "object" || datos === null) return null;

    const { x, y } = datos as { x?: unknown; y?: unknown };
    if (typeof x !== "number" || typeof y !== "number") return null;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

    return { x, y };
  } catch {
    return null;
  }
}

export function guardarPosicionBurbuja(
  posicion: PosicionBurbuja,
  almacen: Storage | null = almacenLocal(),
): void {
  try {
    almacen?.setItem(CLAVE_POSICION_BURBUJA, JSON.stringify({ x: posicion.x, y: posicion.y }));
  } catch {
    // La posición es una preferencia cosmética: si el almacenamiento falla,
    // la burbuja sigue siendo arrastrable durante la sesión.
  }
}

export function useChatBubblePosition(options: UseChatBubblePositionOptions) {
  const { width: anchoPantalla, height: altoPantalla } = useWindowSize();
  const seArrastro = shallowRef(false);

  const limites = computed<LimitesBurbuja>(() => ({
    ancho: anchoPantalla.value,
    alto: altoPantalla.value,
    anchoElemento: toValue(options.contenedor)?.offsetWidth,
    altoElemento: toValue(options.contenedor)?.offsetHeight,
  }));

  const asa = computed(() => toValue(options.asa) ?? toValue(options.contenedor));

  const { position, isDragging } = useDraggable(asa, {
    preventDefault: true,
    onStart() {
      seArrastro.value = false;
    },
    onMove() {
      seArrastro.value = true;
      position.value = limitarPosicionBurbuja(position.value, limites.value);
    },
    onEnd() {
      position.value = limitarPosicionBurbuja(position.value, limites.value);
      guardarPosicionBurbuja(position.value);
    },
  });

  const posicionInicial = (): PosicionBurbuja => {
    const guardada = leerPosicionBurbuja();
    return guardada
      ? limitarPosicionBurbuja(guardada, limites.value)
      : posicionPorDefectoBurbuja(limites.value);
  };

  position.value = posicionInicial();

  onMounted(() => {
    // Ya con el DOM medido, se vuelve a limitar con el tamaño real del elemento.
    position.value = posicionInicial();
  });

  watch([anchoPantalla, altoPantalla], () => {
    position.value = limitarPosicionBurbuja(position.value, limites.value);
  });

  const estilo = computed(() => ({
    left: `${position.value.x}px`,
    top: `${position.value.y}px`,
  }));

  /** Consume la marca de arrastre para que soltar el puntero no cuente como clic. */
  function consumirArrastre(): boolean {
    const hubo = seArrastro.value;
    seArrastro.value = false;
    return hubo;
  }

  return {
    posicion: readonly(position),
    estilo,
    anchoPantalla,
    arrastrando: isDragging,
    consumirArrastre,
  };
}
