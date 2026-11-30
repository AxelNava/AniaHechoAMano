import { readonly, shallowRef } from "vue";
import { useEventListener } from "@vueuse/core";

// ────────────────────────────────────────────────────────────────────────────
// Estado del panel del chat (T8): abierto/cerrado y cierre con Escape.
// El foco lo gestiona la burbuja; aquí sólo vive el estado y el atajo de teclado.
// ────────────────────────────────────────────────────────────────────────────

export function useChatPanel() {
  const abierto = shallowRef(false);

  function abrir(): void {
    abierto.value = true;
  }

  function cerrar(): void {
    abierto.value = false;
  }

  function alternar(): void {
    abierto.value = !abierto.value;
  }

  useEventListener(document, "keydown", (evento: KeyboardEvent) => {
    if (!abierto.value || evento.key !== "Escape") return;

    cerrar();
  });

  return { abierto: readonly(abierto), abrir, cerrar, alternar };
}
