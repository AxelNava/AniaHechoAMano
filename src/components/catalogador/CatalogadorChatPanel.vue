<script setup lang="ts">
import { nextTick, shallowRef, useTemplateRef, watch } from "vue";
import { AudioLines, CheckCircle2, PackagePlus, RefreshCw, RotateCcw, Sparkles } from "lucide-vue-next";
import { Button } from "@/components/ui/button";
import CatalogadorCompositor from "@/components/catalogador/CatalogadorCompositor.vue";
import type { EnvioTurnoCatalogador } from "@/composables/catalogador/useCatalogadorChat";
import type { MensajeCatalogadorChat } from "@/types/catalogador/catalogadorDto";
import type { CategoryDto } from "@/types/categories/categoryDto";
import { formatearMonedaMxn } from "@/utils/catalogadorCosteo";

interface Props {
  mensajes: readonly MensajeCatalogadorChat[];
  enviando: boolean;
  error: string;
  puedeReintentar: boolean;
  envioExitosoTick: number;
  tieneBorrador: boolean;
  confirmado: boolean;
  categorias: readonly CategoryDto[];
  categoriaInicialId: number | null;
}

interface Emits {
  enviar: [payload: EnvioTurnoCatalogador];
  reintentar: [];
  reiniciar: [];
  "update:categoriaInicialId": [id: number | null];
}

const props = defineProps<Props>();
const emit = defineEmits<Emits>();

const listaMensajesRef = useTemplateRef<HTMLDivElement>("listaMensajes");
const compositorRef = useTemplateRef<InstanceType<typeof CatalogadorCompositor>>("compositor");
const confirmandoReinicio = shallowRef(false);

const EJEMPLOS_INICIALES = [
  "Piñata temática de 60 cm con papel crepé y cartón reciclado, tarda 3 horas en armarse.",
  "Taza blanca sublimada de 11 oz con caja de regalo y moño de listón satinado.",
  "Topper personalizado para pastel en cartulina metálica y acetato, diseño de 40 min.",
] as const;

watch(
  () => [props.mensajes.length, props.enviando],
  async () => {
    await nextTick();
    if (listaMensajesRef.value) {
      listaMensajesRef.value.scrollTop = listaMensajesRef.value.scrollHeight;
    }
  },
);

watch(
  () => props.mensajes.length,
  (total) => {
    if (total === 0) {
      confirmandoReinicio.value = false;
    }
  },
);

function onCambiarCategoria(evento: Event): void {
  const valor = (evento.target as HTMLSelectElement).value;
  emit("update:categoriaInicialId", valor ? Number(valor) : null);
}

function usarEjemplo(textoEjemplo: string): void {
  compositorRef.value?.aplicarSugerencia(textoEjemplo);
}

function confirmarReinicio(): void {
  confirmandoReinicio.value = false;
  emit("reiniciar");
}
</script>

<template>
  <section
    class="flex h-full min-h-[440px] flex-col overflow-hidden rounded-xl border border-border bg-card lg:min-h-0"
    aria-label="Conversación del catalogador"
  >
    <header class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
      <div class="flex items-center gap-2">
        <Sparkles class="h-4 w-4 text-brand-ink" aria-hidden="true" />
        <h2 class="text-sm font-semibold text-foreground">Conversación</h2>
      </div>

      <div class="flex items-center gap-2">
        <template v-if="!tieneBorrador">
          <label for="catalogador-cat-inicial" class="sr-only">Categoría inicial (opcional)</label>
          <select
            id="catalogador-cat-inicial"
            :value="categoriaInicialId ?? ''"
            :disabled="enviando"
            class="h-8 max-w-[180px] rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            @change="onCambiarCategoria"
          >
            <option value="">Categoría automática</option>
            <option v-for="cat in categorias" :key="cat.id" :value="cat.id">
              {{ cat.nombre }}
            </option>
          </select>
        </template>

        <template v-if="(mensajes.length > 0 || tieneBorrador) && !confirmado">
          <div v-if="confirmandoReinicio" class="flex items-center gap-1.5">
            <span class="text-xs font-medium text-foreground">¿Reiniciar?</span>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              class="h-7 px-2 text-xs"
              :disabled="enviando"
              @click="confirmarReinicio"
            >
              Sí, borrar
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="h-7 px-2 text-xs"
              @click="confirmandoReinicio = false"
            >
              Cancelar
            </Button>
          </div>
          <Button
            v-else
            type="button"
            variant="ghost"
            size="sm"
            :disabled="enviando"
            aria-label="Iniciar nueva catalogación"
            @click="confirmandoReinicio = true"
          >
            <RotateCcw class="mr-1 h-3.5 w-3.5" />
            Reiniciar
          </Button>
        </template>
      </div>
    </header>

    <div
      ref="listaMensajes"
      class="min-h-0 flex-1 space-y-3 overflow-y-auto bg-muted/20 p-4"
      role="log"
      aria-live="polite"
    >
      <div
        v-if="mensajes.length === 0"
        class="flex flex-col justify-start space-y-4 py-1"
      >
        <div class="space-y-1.5">
          <p class="text-sm font-medium text-foreground">
            Describe o muestra el producto que deseas registrar
          </p>
          <p class="text-xs leading-relaxed text-muted-foreground">
            Puedes escribir texto, adjuntar o pegar una foto, grabar una nota de voz o subir un
            audio. El catalogador propondrá materiales, tiempos, proveedores y precio sugerido sin
            guardar nada hasta que tú confirmes.
          </p>
        </div>

        <div class="space-y-2">
          <div>
            <p class="text-xs font-medium text-foreground">Ejemplos rápidos para empezar</p>
            <p class="text-xs text-muted-foreground">
              Haz clic en uno para cargarlo en el cuadro de texto y editarlo antes de enviar.
            </p>
          </div>
          <div class="flex flex-col gap-1.5">
            <button
              v-for="ejemplo in EJEMPLOS_INICIALES"
              :key="ejemplo"
              type="button"
              class="rounded-lg border border-border bg-card px-3 py-2 text-left text-xs text-foreground transition-colors hover:border-brand-ink/40 hover:bg-brand-surface/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              @click="usarEjemplo(ejemplo)"
            >
              {{ ejemplo }}
            </button>
          </div>
        </div>
      </div>

      <article
        v-for="msg in mensajes"
        :key="msg.id"
        class="flex flex-col gap-1"
        :class="msg.rol === 'user' ? 'items-end' : 'items-start'"
      >
        <div
          class="max-w-[90%] space-y-2 rounded-xl px-3.5 py-2.5 text-sm leading-relaxed"
          :class="
            msg.rol === 'user'
              ? 'bg-brand-cta text-brand-cta-foreground'
              : 'border border-border bg-card text-foreground'
          "
        >
          <img
            v-if="msg.imagenPreview"
            :src="msg.imagenPreview"
            alt="Imagen enviada para catalogar"
            class="max-h-44 w-auto rounded-lg border border-brand-cta-foreground/20 object-cover"
          />

          <div
            v-if="msg.audioEtiqueta"
            class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs"
            :class="
              msg.rol === 'user'
                ? 'bg-brand-cta-foreground/15 text-brand-cta-foreground'
                : 'bg-muted text-foreground'
            "
          >
            <AudioLines class="h-3.5 w-3.5 shrink-0" />
            <span>{{ msg.audioEtiqueta }}</span>
          </div>

          <p class="whitespace-pre-wrap break-words">{{ msg.texto }}</p>

          <div
            v-if="msg.transcripcionAudio"
            class="rounded-md border border-border bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground"
          >
            <span class="font-medium text-foreground">Transcripción del audio: </span>
            <span>{{ msg.transcripcionAudio }}</span>
          </div>

          <div
            v-if="msg.resumenTurno"
            class="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-2 text-xs text-muted-foreground"
          >
            <span class="font-medium text-foreground">{{ msg.resumenTurno.productoNombre }}</span>
            <span class="tabular-nums">{{ msg.resumenTurno.totalComponentes }} comp.</span>
            <span class="font-medium tabular-nums text-brand-ink">
              {{ formatearMonedaMxn(msg.resumenTurno.precioSugerido) }}
            </span>
          </div>
        </div>
      </article>

      <div
        v-if="enviando"
        class="flex items-start"
        role="status"
        aria-label="El catalogador está analizando"
      >
        <div class="w-4/5 space-y-2 rounded-xl border border-border bg-card px-3.5 py-3">
          <div class="h-3 w-2/3 animate-pulse rounded bg-muted" />
          <div class="h-3 w-1/2 animate-pulse rounded bg-muted" />
          <p class="text-xs text-muted-foreground">
            Analizando materiales, tiempos y costos del producto…
          </p>
        </div>
      </div>

      <div
        v-if="error"
        role="alert"
        class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
      >
        <span>{{ error }}</span>
        <Button
          v-if="puedeReintentar"
          type="button"
          variant="outline"
          size="sm"
          class="h-7 border-destructive/40 px-2.5 text-xs text-destructive hover:bg-destructive/10"
          @click="emit('reintentar')"
        >
          <RefreshCw class="mr-1 h-3 w-3" />
          Reintentar
        </Button>
      </div>
    </div>

    <div
      v-if="confirmado"
      class="shrink-0 space-y-2.5 border-t border-border bg-brand-surface/35 p-3.5"
      role="status"
    >
      <div class="flex items-start gap-2.5">
        <CheckCircle2 class="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
        <div class="min-w-0 space-y-0.5">
          <p class="text-xs font-semibold text-foreground">Catalogación confirmada</p>
          <p class="text-xs leading-relaxed text-muted-foreground">
            Esta conversación quedó cerrada tras registrar el producto. Inicia una nueva sesión para
            catalogar otro.
          </p>
        </div>
      </div>
      <Button
        type="button"
        size="sm"
        class="w-full bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta/90 sm:w-auto"
        @click="emit('reiniciar')"
      >
        <PackagePlus class="mr-1.5 h-4 w-4" />
        Catalogar otro producto
      </Button>
    </div>

    <CatalogadorCompositor
      v-else
      ref="compositor"
      :enviando="enviando"
      :tiene-borrador="tieneBorrador"
      :envio-exitoso-tick="envioExitosoTick"
      @enviar="emit('enviar', $event)"
    />
  </section>
</template>
