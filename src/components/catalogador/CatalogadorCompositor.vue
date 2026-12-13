<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from "vue";
import {
  AudioLines,
  ImagePlus,
  Loader2,
  Mic,
  SendHorizontal,
  Square,
  Trash2,
  X,
} from "lucide-vue-next";
import { Button } from "@/components/ui/button";
import { useImagenAdjunta, TIPOS_IMAGEN_PERMITIDOS } from "@/composables/chat/useImagenAdjunta";
import { useGrabacionVoz } from "@/composables/catalogador/useGrabacionVoz";
import type { EnvioTurnoCatalogador } from "@/composables/catalogador/useCatalogadorChat";
import { formatearDuracionSegundos } from "@/utils/catalogadorCosteo";

interface Props {
  enviando: boolean;
  tieneBorrador: boolean;
  envioExitosoTick: number;
}

interface Emits {
  enviar: [payload: EnvioTurnoCatalogador];
}

const props = defineProps<Props>();
const emit = defineEmits<Emits>();

const texto = shallowRef("");
const archivoImagenActual = shallowRef<File | null>(null);
const dragDepth = shallowRef(0);
const arrastrandoArchivo = computed(() => dragDepth.value > 0);
const errorArrastre = shallowRef("");
const anuncioGrabacion = shallowRef("");

const inputImagenRef = useTemplateRef<HTMLInputElement>("inputImagen");
const inputAudioRef = useTemplateRef<HTMLInputElement>("inputAudio");
const textareaRef = useTemplateRef<HTMLTextAreaElement>("textarea");

const {
  imagen: imagenAdjunta,
  error: errorImagen,
  adjuntar: adjuntarImagen,
  quitar: quitarImagenBase,
} = useImagenAdjunta();

const {
  soportaGrabacion,
  grabando,
  procesando: procesandoAudio,
  duracionSegundos,
  audio: audioAdjunto,
  error: errorAudio,
  iniciarGrabacion,
  detenerGrabacion,
  cancelarGrabacion,
  seleccionarArchivoAudio,
  limpiarAudio,
} = useGrabacionVoz();

const acceptImagen = TIPOS_IMAGEN_PERMITIDOS.join(",");
const acceptAudio = "audio/*,.mp3,.wav,.m4a,.ogg,.webm,.aac,.flac";

const errorAdjunto = computed(() => errorArrastre.value || errorImagen.value || errorAudio.value);

const puedeEnviar = computed(() => {
  if (props.enviando || grabando.value || procesandoAudio.value) {
    return false;
  }
  return Boolean(texto.value.trim() || imagenAdjunta.value || audioAdjunto.value);
});

const placeholderTexto = computed(() =>
  props.tieneBorrador
    ? "Pide un ajuste al borrador (ej. cambia el margen a 120% o agrega caja decorativa)…"
    : "Describe el producto, sus materiales o adjunta una foto y nota de voz…",
);

const tiempoGrabacionFormateado = computed(() => formatearDuracionSegundos(duracionSegundos.value));

watch(
  () => props.envioExitosoTick,
  () => {
    texto.value = "";
    errorArrastre.value = "";
    quitarImagen();
    limpiarAudio();
  },
);

watch(grabando, (activa, previa) => {
  if (activa && !previa) {
    anuncioGrabacion.value = "Grabación de voz iniciada. Duración máxima 4 minutos.";
  } else if (!activa && previa) {
    anuncioGrabacion.value = "Grabación de voz finalizada.";
  }
});

function quitarImagen(): void {
  quitarImagenBase();
  archivoImagenActual.value = null;
}

async function onSeleccionarImagen(evento: Event): Promise<void> {
  const input = evento.target as HTMLInputElement;
  const archivo = input.files?.[0];
  input.value = "";
  if (!archivo) {
    return;
  }
  errorArrastre.value = "";
  const ok = await adjuntarImagen(archivo);
  if (ok) {
    archivoImagenActual.value = archivo;
  }
}

async function onSeleccionarAudio(evento: Event): Promise<void> {
  const input = evento.target as HTMLInputElement;
  const archivo = input.files?.[0];
  input.value = "";
  if (!archivo) {
    return;
  }
  errorArrastre.value = "";
  await seleccionarArchivoAudio(archivo);
}

async function onPegar(evento: ClipboardEvent): Promise<void> {
  const items = evento.clipboardData?.items;
  if (!items) {
    return;
  }
  for (const item of Array.from(items)) {
    if (item.type.startsWith("image/")) {
      const archivo = item.getAsFile();
      if (archivo) {
        evento.preventDefault();
        errorArrastre.value = "";
        const ok = await adjuntarImagen(archivo);
        if (ok) {
          archivoImagenActual.value = archivo;
        }
        return;
      }
    }
  }
}

function onDragEnter(): void {
  dragDepth.value += 1;
}

function onDragLeave(): void {
  dragDepth.value = Math.max(0, dragDepth.value - 1);
}

async function onSoltarArchivo(evento: DragEvent): Promise<void> {
  dragDepth.value = 0;
  errorArrastre.value = "";
  const archivo = evento.dataTransfer?.files?.[0];
  if (!archivo) {
    return;
  }
  if (archivo.type.startsWith("image/")) {
    const ok = await adjuntarImagen(archivo);
    if (ok) {
      archivoImagenActual.value = archivo;
    }
    return;
  }
  if (archivo.type.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|webm|aac|flac)$/i.test(archivo.name)) {
    await seleccionarArchivoAudio(archivo);
    return;
  }
  errorArrastre.value =
    "Formato no compatible. Arrastra una imagen (JPG, PNG, WebP) o un audio (MP3, WAV, M4A, OGG, WebM).";
}

function enviarMensaje(): void {
  if (!puedeEnviar.value) {
    return;
  }
  errorArrastre.value = "";

  emit("enviar", {
    texto: texto.value.trim() || undefined,
    imagenDataUri: imagenAdjunta.value?.dataUri,
    imagenFile: archivoImagenActual.value,
    audioDataUri: audioAdjunto.value?.dataUri,
    audioEtiqueta: audioAdjunto.value?.nombre,
  });
}

function onKeydownTextarea(evento: KeyboardEvent): void {
  if (evento.key === "Enter" && !evento.shiftKey) {
    evento.preventDefault();
    enviarMensaje();
  }
}

function aplicarSugerencia(sugerencia: string): void {
  texto.value = sugerencia;
  textareaRef.value?.focus();
}

defineExpose({ aplicarSugerencia });
</script>

<template>
  <form
    data-catalogador-chat-form
    class="shrink-0 border-t border-border bg-card p-3 transition-colors"
    :class="arrastrandoArchivo ? 'bg-brand-surface/40 ring-2 ring-inset ring-brand-ink/40' : ''"
    @submit.prevent="enviarMensaje"
    @dragenter.prevent="onDragEnter"
    @dragover.prevent
    @dragleave.prevent="onDragLeave"
    @drop.prevent="onSoltarArchivo"
  >
    <input
      ref="inputImagen"
      type="file"
      :accept="acceptImagen"
      tabindex="-1"
      aria-hidden="true"
      class="sr-only"
      @change="onSeleccionarImagen"
    />
    <input
      ref="inputAudio"
      type="file"
      :accept="acceptAudio"
      tabindex="-1"
      aria-hidden="true"
      class="sr-only"
      @change="onSeleccionarAudio"
    />
    <span class="sr-only" role="status" aria-live="polite">{{ anuncioGrabacion }}</span>

    <p
      v-if="errorAdjunto"
      role="alert"
      class="mb-2 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive"
    >
      {{ errorAdjunto }}
    </p>

    <div v-if="imagenAdjunta || audioAdjunto" class="mb-2.5 flex flex-col gap-2">
      <div
        v-if="imagenAdjunta"
        class="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/50 p-2"
      >
        <div class="flex min-w-0 items-center gap-2.5">
          <img
            :src="imagenAdjunta.dataUri"
            :alt="imagenAdjunta.nombre"
            class="h-11 w-11 shrink-0 rounded-md border border-border object-cover"
          />
          <div class="min-w-0">
            <p class="truncate text-xs font-medium text-foreground">{{ imagenAdjunta.nombre }}</p>
            <p class="text-xs text-muted-foreground">Imagen lista para analizar y usar de portada</p>
          </div>
        </div>
        <button
          type="button"
          class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Quitar imagen adjunta"
          @click="quitarImagen"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div
        v-if="audioAdjunto"
        class="flex flex-col gap-1.5 rounded-md border border-border bg-muted/50 p-2"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-2">
            <AudioLines class="h-4 w-4 shrink-0 text-brand-ink" />
            <span class="truncate text-xs font-medium text-foreground">
              {{ audioAdjunto.nombre }}
            </span>
          </div>
          <button
            type="button"
            class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Quitar audio adjunto"
            @click="limpiarAudio"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
        <audio
          :src="audioAdjunto.previewUrl"
          controls
          preload="metadata"
          class="h-8 w-full"
        />
      </div>
    </div>

    <div
      v-if="grabando"
      class="mb-2.5 flex items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2"
    >
      <div class="flex items-center gap-2">
        <span class="h-2.5 w-2.5 animate-pulse rounded-full bg-destructive" aria-hidden="true" />
        <span class="text-xs font-medium text-foreground">Grabando…</span>
        <span class="font-mono text-xs font-semibold tabular-nums text-destructive">
          {{ tiempoGrabacionFormateado }} / 04:00
        </span>
      </div>
      <div class="flex items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Cancelar grabación"
          @click="cancelarGrabacion"
        >
          <Trash2 class="mr-1 h-3.5 w-3.5" />
          Cancelar
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          aria-label="Detener grabación"
          @click="detenerGrabacion"
        >
          <Square class="mr-1 h-3.5 w-3.5 fill-current" />
          Detener
        </Button>
      </div>
    </div>

    <div class="flex flex-col gap-2">
      <label for="catalogador-mensaje" class="sr-only">Mensaje para el catalogador</label>
      <textarea
        id="catalogador-mensaje"
        ref="textarea"
        v-model="texto"
        rows="2"
        maxlength="2000"
        :disabled="enviando"
        :placeholder="placeholderTexto"
        class="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
        @keydown="onKeydownTextarea"
        @paste="onPegar"
      />

      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="enviando || grabando"
            aria-label="Adjuntar imagen de producto"
            @click="inputImagenRef?.click()"
          >
            <ImagePlus class="mr-1.5 h-4 w-4" />
            Imagen
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="enviando || !soportaGrabacion || grabando || procesandoAudio"
            :title="
              soportaGrabacion
                ? 'Grabar nota de voz con micrófono (máx. 4 min)'
                : 'Tu navegador no soporta grabación de micrófono'
            "
            aria-label="Grabar nota de voz"
            @click="iniciarGrabacion"
          >
            <Mic class="mr-1.5 h-4 w-4" />
            Voz
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="enviando || grabando || procesandoAudio"
            title="Subir archivo de audio (máx. 7 MB)"
            aria-label="Subir archivo de audio"
            @click="inputAudioRef?.click()"
          >
            <AudioLines class="mr-1.5 h-4 w-4" />
            Audio
          </Button>
        </div>

        <Button
          type="submit"
          size="sm"
          :disabled="!puedeEnviar"
          class="bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta/90 disabled:opacity-50"
        >
          <Loader2 v-if="enviando || procesandoAudio" class="mr-1.5 h-4 w-4 animate-spin" />
          <SendHorizontal v-else class="mr-1.5 h-4 w-4" />
          {{ enviando ? "Analizando…" : tieneBorrador ? "Refinar borrador" : "Generar borrador" }}
        </Button>
      </div>

      <p class="text-xs text-muted-foreground">
        Enter envía · Shift+Enter salta línea · Pega o arrastra fotos y audios (máx. 4 min / 7 MB).
      </p>
    </div>
  </form>
</template>
