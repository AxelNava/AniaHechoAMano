<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from "vue";
import { Send, X } from "lucide-vue-next";

// ────────────────────────────────────────────────────────────────────────────
// Panel del asistente (T8). Es el cascarón de la conversación: hasta que exista
// el endpoint del bot (T7) muestra un estado vacío informativo, nunca un error.
// Los slots `mensajes` y `compositor` dejan el panel listo para componerse.
// ────────────────────────────────────────────────────────────────────────────

const props = defineProps<{ id: string }>();
const emit = defineEmits<{ cerrar: [] }>();

const botonCerrar = useTemplateRef<HTMLButtonElement>("botonCerrar");
const idTitulo = computed(() => `${props.id}-titulo`);
const idMensaje = computed(() => `${props.id}-mensaje`);

onMounted(() => {
  botonCerrar.value?.focus();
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

    <div class="flex-1 space-y-2 overflow-y-auto px-4 py-4">
      <slot name="mensajes">
        <p
          role="status"
          class="rounded-xl bg-pink-50 px-3 py-2 text-sm text-gray-700 dark:bg-gray-800 dark:text-gray-300"
        >
          El asistente estará disponible muy pronto. Mientras tanto, puedes revisar el catálogo o
          escribirnos por WhatsApp.
        </p>
      </slot>
    </div>

    <slot name="compositor">
      <form
        class="flex items-center gap-2 border-t border-pink-100 px-3 py-3 dark:border-gray-700"
        @submit.prevent
      >
        <label :for="idMensaje" class="sr-only">Mensaje para el asistente</label>
        <input
          :id="idMensaje"
          type="text"
          disabled
          placeholder="Escribe tu mensaje…"
          class="w-full rounded-full border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
        />
        <button
          type="submit"
          disabled
          aria-label="Enviar mensaje"
          class="rounded-full bg-pink-600 p-2 text-white opacity-60 dark:bg-pink-500"
        >
          <Send class="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </slot>
  </section>
</template>
