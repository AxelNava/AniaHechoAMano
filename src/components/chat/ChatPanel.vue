<script setup lang="ts">
import { computed, nextTick, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import { Loader2, LogIn, Send, X } from "lucide-vue-next";
import ChatAdjuntarImagen from "@/components/chat/ChatAdjuntarImagen.vue";
import type { ImagenAdjunta } from "@/composables/chat/useImagenAdjunta";
import { useChatConversacion } from "@/composables/chat/useChatConversacion";

// ────────────────────────────────────────────────────────────────────────────
// Panel del asistente (T8 + T18): hilo de conversación con soporte de imagen
// adjunta (data-URI), rangos aproximados y aviso de derivación a asesor.
// ────────────────────────────────────────────────────────────────────────────

const props = withDefaults(
  defineProps<{
    id: string;
    autenticado?: boolean;
  }>(),
  {
    autenticado: true,
  },
);
const emit = defineEmits<{
  cerrar: [];
  iniciarSesion: [];
}>();

const botonCerrar = useTemplateRef<HTMLButtonElement>("botonCerrar");
const listaMensajes = useTemplateRef<HTMLDivElement>("listaMensajes");
const adjuntarControl = useTemplateRef<InstanceType<typeof ChatAdjuntarImagen>>("adjuntarControl");

const idTitulo = computed(() => `${props.id}-titulo`);
const idMensaje = computed(() => `${props.id}-mensaje`);

const texto = shallowRef("");
const imagenAdjunta = shallowRef<ImagenAdjunta | null>(null);

const { mensajes, enviando, error, cargarHistorial, enviar } = useChatConversacion();

const puedeEnviar = computed(
  () => !enviando.value && (texto.value.trim().length > 0 || imagenAdjunta.value !== null),
);

function alCambiarImagen(imagen: ImagenAdjunta | null): void {
  imagenAdjunta.value = imagen;
}

async function alEnviar(): Promise<void> {
  if (!props.autenticado || !puedeEnviar.value) return;

  const textoActual = texto.value;
  const imagenActual = imagenAdjunta.value;

  texto.value = "";
  adjuntarControl.value?.quitar();

  await enviar(textoActual, imagenActual);
}

watch(
  () => props.autenticado,
  (estaAutenticado) => {
    if (estaAutenticado) {
      void cargarHistorial();
    }
  },
);

watch(
  () => mensajes.value.length,
  async () => {
    await nextTick();
    if (listaMensajes.value) {
      listaMensajes.value.scrollTop = listaMensajes.value.scrollHeight;
    }
  },
);

onMounted(() => {
  botonCerrar.value?.focus();
  if (props.autenticado) {
    void cargarHistorial();
  }
});
</script>

<template>
  <section
    :id="props.id"
    data-test="chat-panel"
    role="dialog"
    aria-modal="false"
    :aria-labelledby="idTitulo"
    class="absolute flex h-96 w-80 flex-col overflow-hidden rounded-2xl border border-pink-100 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900"
  >
    <header
      class="flex items-center justify-between gap-2 border-b border-pink-100 bg-pink-50 px-4 py-3 dark:border-gray-700 dark:bg-gray-800"
    >
      <h2 :id="idTitulo" class="text-sm font-semibold text-gray-900 dark:text-gray-100">
        Asistente de Ania
      </h2>
      <button
        ref="botonCerrar"
        type="button"
        data-test="chat-panel-cerrar"
        aria-label="Cerrar el asistente"
        class="rounded-full p-1 text-gray-500 transition-colors hover:bg-white hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-100"
        @click="emit('cerrar')"
      >
        <X class="h-4 w-4" aria-hidden="true" />
      </button>
    </header>

    <div
      v-if="!props.autenticado"
      data-test="chat-requiere-sesion"
      role="status"
      class="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-6 text-center"
    >
      <div
        class="flex h-12 w-12 items-center justify-center rounded-full bg-pink-50 text-pink-600 dark:bg-pink-950/60 dark:text-pink-300"
      >
        <LogIn class="h-6 w-6" aria-hidden="true" />
      </div>
      <div class="space-y-1">
        <p class="text-sm font-semibold text-gray-900 dark:text-gray-100">
          Inicia sesión para usar el asistente
        </p>
        <p class="text-xs text-gray-600 dark:text-gray-400">
          Necesitas iniciar sesión para hacer consultas, revisar disponibilidad o cotizar tu pedido.
        </p>
      </div>
      <button
        type="button"
        data-test="chat-iniciar-sesion"
        class="mt-1 inline-flex items-center gap-2 rounded-full bg-pink-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-pink-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:ring-offset-2 dark:bg-pink-500 dark:hover:bg-pink-400"
        @click="emit('iniciarSesion')"
      >
        <LogIn class="h-4 w-4" aria-hidden="true" />
        Iniciar sesión
      </button>
    </div>

    <template v-else>
      <div ref="listaMensajes" class="flex-1 space-y-2.5 overflow-y-auto px-4 py-3">
        <slot name="mensajes">
          <p
            v-if="mensajes.length === 0"
            role="status"
            class="rounded-xl bg-pink-50 px-3 py-2 text-sm text-gray-700 dark:bg-gray-800 dark:text-gray-300"
          >
            Hola, puedes preguntarme por precios aproximados, fechas disponibles o enviarme una foto
            de referencia para cotizar tu pedido.
          </p>

          <article
            v-for="item in mensajes"
            :key="item.id"
            :class="[
              'flex flex-col gap-1.5 rounded-xl px-3 py-2 text-sm',
              item.rol === 'CLIENTE'
                ? 'ml-6 bg-pink-600 text-white'
                : 'mr-6 bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-100',
            ]"
          >
            <img
              v-if="item.imagenDataUri"
              data-test="chat-mensaje-imagen"
              :src="item.imagenDataUri"
              :alt="item.imagenNombre ? `Foto enviada: ${item.imagenNombre}` : 'Foto enviada'"
              class="max-h-36 w-full rounded-lg object-cover"
            />
            <p class="whitespace-pre-wrap break-words">{{ item.texto }}</p>

            <p
              v-if="item.rango"
              data-test="chat-rango"
              class="rounded-lg bg-pink-50 px-2 py-1 text-xs font-medium text-pink-800 dark:bg-pink-950/60 dark:text-pink-200"
            >
              Rango aproximado: ${{ item.rango.precio_minimo }} – ${{ item.rango.precio_maximo }}
              {{ item.rango.moneda }} (confirmado por la administradora)
            </p>

            <p
              v-if="item.derivarAAsesor"
              data-test="chat-handoff"
              class="rounded-lg bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
            >
              Un asesor del taller continuará atendiéndote personalmente.
            </p>
          </article>

          <p
            v-if="enviando"
            role="status"
            class="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400"
          >
            <Loader2 class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Escribiendo…
          </p>

          <p
            v-if="error"
            data-test="chat-error"
            role="alert"
            class="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/50 dark:text-red-300"
          >
            {{ error }}
          </p>
        </slot>
      </div>

      <slot name="compositor">
        <form
          data-test="chat-form"
          class="flex items-end gap-2 border-t border-pink-100 px-3 py-2.5 dark:border-gray-700"
          @submit.prevent="alEnviar"
        >
          <ChatAdjuntarImagen ref="adjuntarControl" @cambio="alCambiarImagen" />

          <label :for="idMensaje" class="sr-only">Mensaje para el asistente</label>
          <input
            :id="idMensaje"
            v-model="texto"
            data-test="chat-input"
            type="text"
            :disabled="enviando"
            placeholder="Escribe tu mensaje…"
            class="w-full rounded-full border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-pink-400 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          />

          <button
            type="submit"
            data-test="chat-enviar"
            :disabled="!puedeEnviar"
            aria-label="Enviar mensaje"
            class="rounded-full bg-pink-600 p-2 text-white transition-opacity disabled:opacity-50 dark:bg-pink-500"
          >
            <Send class="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </slot>
    </template>
  </section>
</template>
