<script setup lang="ts">
import { useId, useTemplateRef, watch } from "vue";
import { ImagePlus, X } from "lucide-vue-next";
import {
  TIPOS_IMAGEN_PERMITIDOS,
  useImagenAdjunta,
  type ImagenAdjunta,
} from "@/composables/chat/useImagenAdjunta";

// ────────────────────────────────────────────────────────────────────────────
// Control para adjuntar una imagen en el compositor del chat (T18, S15).
// Muestra la vista previa y emite el data-URI que viaja al backend (T13).
// El envío del mensaje lo hace el compositor cuando exista el endpoint (T7).
// ────────────────────────────────────────────────────────────────────────────

const emit = defineEmits<{ cambio: [imagen: ImagenAdjunta | null] }>();

const { imagen, error, adjuntar, quitar } = useImagenAdjunta();
const input = useTemplateRef<HTMLInputElement>("input");
const idInput = useId();
const aceptar = TIPOS_IMAGEN_PERMITIDOS.join(",");

async function alSeleccionar(evento: Event): Promise<void> {
  const archivo = (evento.target as HTMLInputElement).files?.[0];
  if (!archivo) return;

  await adjuntar(archivo);
  // Permite volver a elegir el mismo archivo después de quitarlo.
  if (input.value) input.value.value = "";
}

watch(imagen, (actual) => emit("cambio", actual));

defineExpose({ quitar });
</script>

<template>
  <div class="flex flex-col gap-2">
    <div v-if="imagen" class="relative w-fit">
      <img
        data-test="chat-imagen-preview"
        :src="imagen.dataUri"
        :alt="`Imagen adjunta: ${imagen.nombre}`"
        class="h-16 w-16 rounded-lg border border-pink-100 object-cover dark:border-gray-700"
      />
      <button
        type="button"
        data-test="chat-imagen-quitar"
        aria-label="Quitar imagen adjunta"
        class="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full border border-pink-200 bg-white text-gray-500 shadow hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300"
        @click="quitar"
      >
        <X class="h-3 w-3" aria-hidden="true" />
      </button>
    </div>

    <p v-if="error" role="alert" class="text-xs text-red-600 dark:text-red-400">{{ error }}</p>

    <label
      :for="idInput"
      class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-pink-50 hover:text-pink-600 focus-within:ring-2 focus-within:ring-pink-400 dark:text-gray-400 dark:hover:bg-gray-800"
    >
      <span class="sr-only">Adjuntar imagen</span>
      <ImagePlus class="h-5 w-5" aria-hidden="true" />
      <input
        :id="idInput"
        ref="input"
        data-test="chat-imagen-input"
        type="file"
        :accept="aceptar"
        class="sr-only"
        @change="alSeleccionar"
      />
    </label>
  </div>
</template>
