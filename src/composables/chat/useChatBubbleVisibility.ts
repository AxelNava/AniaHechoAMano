import { computed, inject, shallowRef } from "vue";
import { getActivePinia } from "pinia";
import { routeLocationKey } from "vue-router";
import { useAuthStore } from "@/stores/authStore";

// ────────────────────────────────────────────────────────────────────────────
// Visibilidad de la burbuja del chat (T8, S8 y S9).
//
// Sólo hay burbuja cuando hay sesión y la ruta es pública: fuera del panel de
// administración, de las pantallas de acceso/callback y de las rutas que exigen
// sesión sin acceso anónimo. La preferencia de ocultarla vive en localStorage
// como el resto de claves `ania_*`, y se ofrece un control para mostrarla otra
// vez (la preferencia se reescribe al mostrarla).
// ────────────────────────────────────────────────────────────────────────────

export const CLAVE_BURBUJA_OCULTA = "ania_chat_burbuja_oculta";

const RUTAS_SIN_BURBUJA = new Set([
  "/login",
  "/register",
  "/sin-permisos",
  "/forgot-password",
  "/auth/callback",
  "/auth/logout-callback",
]);

const PREFIJOS_SIN_BURBUJA = ["/admin", "/auth", "/settings"];

export interface RutaBurbuja {
  path: string;
  name?: unknown;
  meta?: Record<string, unknown> | null;
}

/** Regla pura: ¿esta ruta admite la burbuja del chat de atención? */
export function esRutaPermitidaParaChat(ruta: RutaBurbuja | null | undefined): boolean {
  if (!ruta || typeof ruta.path !== "string") return false;

  const camino = ruta.path;
  if (RUTAS_SIN_BURBUJA.has(camino)) return false;

  const enPrefijoOculto = PREFIJOS_SIN_BURBUJA.some(
    (prefijo) => camino === prefijo || camino.startsWith(`${prefijo}/`),
  );
  if (enPrefijoOculto) return false;

  // El wizard de pedido declara `requiresAuth` pero permite acceso anónimo.
  if (ruta.meta?.requiresAuth === true && ruta.meta.allowAnonymous !== true) return false;

  return true;
}

const almacenLocal = (): Storage | null =>
  typeof window === "undefined" ? null : window.localStorage;

export function leerBurbujaOculta(almacen: Storage | null = almacenLocal()): boolean {
  try {
    return almacen?.getItem(CLAVE_BURBUJA_OCULTA) === "true";
  } catch {
    return false;
  }
}

export function guardarBurbujaOculta(
  oculta: boolean,
  almacen: Storage | null = almacenLocal(),
): void {
  try {
    almacen?.setItem(CLAVE_BURBUJA_OCULTA, oculta ? "true" : "false");
  } catch {
    // Preferencia cosmética: si el almacenamiento falla, el estado vive en memoria.
  }
}

export function useChatBubbleVisibility() {
  const ruta = inject(routeLocationKey, null);
  const pinia = getActivePinia();
  const authStore = pinia ? useAuthStore(pinia) : null;
  const oculta = shallowRef(leerBurbujaOculta());

  const rutaPermitida = computed(() => esRutaPermitidaParaChat(ruta));
  const conSesion = computed(() => authStore?.authenticated === true);
  const visible = computed(() => conSesion.value && rutaPermitida.value);

  function ocultar(): void {
    oculta.value = true;
    guardarBurbujaOculta(true);
  }

  function mostrar(): void {
    oculta.value = false;
    guardarBurbujaOculta(false);
  }

  return { visible, oculta, ocultar, mostrar };
}
