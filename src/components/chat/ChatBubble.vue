<script setup lang="ts">
import { computed, inject, useTemplateRef, watch } from "vue";
import { getActivePinia } from "pinia";
import { routeLocationKey, routerKey } from "vue-router";
import { MessageCircle, X } from "lucide-vue-next";
import ChatPanel from "./ChatPanel.vue";
import { useChatBubbleVisibility } from "@/composables/chat/useChatBubbleVisibility";
import { useChatBubblePosition } from "@/composables/chat/useChatBubblePosition";
import { useChatPanel } from "@/composables/chat/useChatPanel";
import { useAuthStore } from "@/stores/authStore";

// ────────────────────────────────────────────────────────────────────────────
// Burbuja flotante del chat (T8, S8 y S9).
//
// Visible en rutas públicas (con o sin sesión). Se arrastra libremente por la
// UI, guarda su posición en localStorage, se puede ocultar (con un control
// accesible para mostrarla de nuevo) y abre/cierra el panel del asistente.
// ────────────────────────────────────────────────────────────────────────────

const ID_PANEL = "ania-chat-panel";

// Medidas de `ChatPanel.vue` (`w-80` y `h-96`): se usan para decidir hacia dónde
// abrir el panel sin salirse del viewport.
const ANCHO_PANEL = 320;
const ALTO_PANEL = 384;
const SEPARACION_PANEL = 12;

const { visible, oculta, ocultar, mostrar } = useChatBubbleVisibility();
const { abierto, alternar, cerrar } = useChatPanel();

const pinia = getActivePinia();
const authStore = pinia ? useAuthStore(pinia) : null;
const autenticado = computed(() => authStore?.authenticated === true);

const router = inject(routerKey, null);
const ruta = inject(routeLocationKey, null);

const contenedor = useTemplateRef<HTMLElement>("contenedor");
const asa = useTemplateRef<HTMLButtonElement>("asa");

const { posicion, estilo, anchoPantalla, consumirArrastre } = useChatBubblePosition({
  contenedor,
  asa,
});

const mostrarBurbuja = computed(() => visible.value && !oculta.value);
const mostrarRestaurador = computed(() => visible.value && oculta.value);

const panelAbajo = computed(() => posicion.value.y < ALTO_PANEL + SEPARACION_PANEL);
const panelAlineadoDerecha = computed(
  () => posicion.value.x + ANCHO_PANEL + SEPARACION_PANEL > anchoPantalla.value,
);

const clasesPanel = computed(() => [
  panelAbajo.value ? "top-full mt-3" : "bottom-full mb-3",
  panelAlineadoDerecha.value ? "right-0" : "left-0",
]);

function alPulsarBurbuja(): void {
  // Arrastrar la burbuja no debe abrir el panel al soltar el puntero.
  if (consumirArrastre()) return;

  alternar();
}

function alOcultar(): void {
  cerrar();
  ocultar();
}

function alIniciarSesion(): void {
  cerrar();
  if (!router) return;

  const returnUrl = typeof ruta?.fullPath === "string" && ruta.fullPath.length > 0
    ? ruta.fullPath
    : undefined;

  void router.push(returnUrl ? { path: "/login", query: { returnUrl } } : { path: "/login" });
}

watch(mostrarBurbuja, (seMuestra) => {
  if (!seMuestra) cerrar();
});

watch(
  abierto,
  (estaAbierto) => {
    if (estaAbierto) return;

    asa.value?.focus();
  },
  { flush: "post" },
);
</script>

<template>
  <div
    v-if="mostrarBurbuja"
    ref="contenedor"
    data-test="chat-burbuja"
    class="fixed z-50 h-14 w-14"
    :style="estilo"
  >
    <button
      ref="asa"
      type="button"
      data-test="chat-burbuja-boton"
      class="flex h-14 w-14 cursor-grab touch-none items-center justify-center rounded-full bg-brand-cta text-brand-cta-foreground shadow-lg shadow-brand-cta/25 transition-[background-color,transform] hover:scale-105 hover:bg-brand-cta-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:cursor-grabbing active:scale-95"
      :aria-expanded="abierto"
      :aria-controls="ID_PANEL"
      :aria-label="abierto ? 'Cerrar el asistente' : 'Abrir el asistente'"
      @click="alPulsarBurbuja"
    >
      <X v-if="abierto" class="h-6 w-6" aria-hidden="true" />
      <MessageCircle v-else class="h-6 w-6" aria-hidden="true" />
    </button>

    <button
      type="button"
      data-test="chat-burbuja-ocultar"
      aria-label="Ocultar el asistente"
      class="absolute -right-2.5 -top-2.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-brand-border bg-card text-brand-ink shadow-sm transition-colors after:absolute after:-inset-2 after:content-[''] hover:bg-brand-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      @click="alOcultar"
    >
      <X class="h-3.5 w-3.5" aria-hidden="true" />
    </button>

    <ChatPanel
      v-if="abierto"
      :id="ID_PANEL"
      :autenticado="autenticado"
      :class="clasesPanel"
      @cerrar="cerrar"
      @iniciar-sesion="alIniciarSesion"
    />
  </div>

  <button
    v-else-if="mostrarRestaurador"
    type="button"
    data-test="chat-burbuja-restaurar"
    class="fixed bottom-6 right-6 z-50 flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-brand-border bg-card px-4 py-2 font-sans text-sm font-medium text-brand-ink shadow-lg transition-colors hover:bg-brand-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    @click="mostrar"
  >
    <MessageCircle class="h-4 w-4 text-brand-ink" aria-hidden="true" />
    Mostrar asistente
  </button>
</template>
