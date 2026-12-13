<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import { onBeforeRouteLeave } from "vue-router";
import { ArrowLeft } from "lucide-vue-next";
import { Button } from "@/components/ui/button";
import CatalogadorChatPanel from "@/components/catalogador/CatalogadorChatPanel.vue";
import CatalogadorBorradorPanel from "@/components/catalogador/CatalogadorBorradorPanel.vue";
import { useCatalogadorChat } from "@/composables/catalogador/useCatalogadorChat";
import { useCategoriesStore } from "@/stores/categoriesStore";

const categoriesStore = useCategoriesStore();

const {
  mensajes,
  borrador,
  resumenCosteoVivo,
  ultimoResultado,
  advertenciaPortadaPostConfirmacion,
  enviando,
  confirmando,
  error,
  errorConfirmacion,
  erroresCampos,
  categoriaInicialId,
  imagenPortadaPreview,
  tieneImagenPortada,
  puedeDeshacerRefinamiento,
  puedeReintentar,
  tieneCambiosSinGuardar,
  envioExitosoTick,
  anuncioEstado,
  enviarTurno,
  reintentarUltimoTurno,
  deshacerUltimoRefinamiento,
  establecerImagenPortada,
  quitarImagenPortada,
  actualizarProducto,
  actualizarComponente,
  agregarComponente,
  eliminarComponente,
  aplicarPrecioSugerido,
  confirmarCatalogacion,
  establecerCategoriaInicial,
  reiniciarSesion,
} = useCatalogadorChat();

const categoriasActivas = computed(() => categoriesStore.categories);
const tieneBorrador = computed(() => borrador.value !== null);
const pestanaMovil = shallowRef<"chat" | "borrador">("chat");
const tabChatRef = useTemplateRef<HTMLButtonElement>("tabChat");
const tabBorradorRef = useTemplateRef<HTMLButtonElement>("tabBorrador");

function seleccionarPestanaMovil(destino: "chat" | "borrador", moverFoco = false): void {
  pestanaMovil.value = destino;
  if (moverFoco) {
    (destino === "chat" ? tabChatRef.value : tabBorradorRef.value)?.focus();
  }
}

function onKeydownTabMovil(evento: KeyboardEvent): void {
  if (evento.key === "ArrowRight" || evento.key === "ArrowLeft") {
    evento.preventDefault();
    seleccionarPestanaMovil(pestanaMovil.value === "chat" ? "borrador" : "chat", true);
  } else if (evento.key === "Home") {
    evento.preventDefault();
    seleccionarPestanaMovil("chat", true);
  } else if (evento.key === "End") {
    evento.preventDefault();
    seleccionarPestanaMovil("borrador", true);
  }
}

watch(tieneBorrador, (hayBorrador, habiaBorrador) => {
  if (hayBorrador && !habiaBorrador) {
    pestanaMovil.value = "borrador";
  } else if (!hayBorrador) {
    pestanaMovil.value = "chat";
  }
});

function onBeforeUnload(evento: BeforeUnloadEvent): void {
  if (!tieneCambiosSinGuardar.value) {
    return;
  }
  evento.preventDefault();
}

function onKeydownGlobal(evento: KeyboardEvent): void {
  if ((evento.ctrlKey || evento.metaKey) && evento.key === "Enter") {
    const target = evento.target as HTMLElement | null;
    if (target?.closest("[data-catalogador-chat-form]")) {
      return;
    }
    if (tieneBorrador.value && !ultimoResultado.value && !confirmando.value && !enviando.value) {
      evento.preventDefault();
      void confirmarCatalogacion();
    }
  }
}

onBeforeRouteLeave(() => {
  if (!tieneCambiosSinGuardar.value) {
    return true;
  }
  return window.confirm(
    "Tienes un borrador sin confirmar. Si sales ahora perderás los cambios de esta catalogación.",
  );
});

onMounted(() => {
  void categoriesStore.fetchCategories();
  window.addEventListener("beforeunload", onBeforeUnload);
  window.addEventListener("keydown", onKeydownGlobal);
});

onBeforeUnmount(() => {
  window.removeEventListener("beforeunload", onBeforeUnload);
  window.removeEventListener("keydown", onKeydownGlobal);
});
</script>

<template>
  <div class="mx-auto flex w-full max-w-7xl flex-col px-4 pb-4 pt-1 sm:px-6 lg:h-[calc(100dvh-5.75rem)] lg:overflow-hidden">
    <span class="sr-only" role="status" aria-live="polite">{{ anuncioEstado }}</span>

    <header class="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          Catalogador IA
        </h1>
        <p class="mt-0.5 text-sm text-muted-foreground">
          Registra nuevos productos con foto, voz, audio o texto y revisa el costeo antes de guardar.
        </p>
      </div>

      <Button as-child variant="outline" size="sm">
        <router-link to="/admin/products">
          <ArrowLeft class="mr-1.5 h-4 w-4" />
          Volver a productos
        </router-link>
      </Button>
    </header>

    <div
      class="mb-3 grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-muted/40 p-1 lg:hidden"
      role="tablist"
      aria-label="Cambiar entre conversación y borrador"
    >
      <button
        id="tab-catalogador-chat"
        ref="tabChat"
        type="button"
        role="tab"
        aria-controls="panel-catalogador-chat"
        :aria-selected="pestanaMovil === 'chat'"
        :tabindex="pestanaMovil === 'chat' ? 0 : -1"
        class="inline-flex min-h-11 items-center justify-center rounded-md px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        :class="
          pestanaMovil === 'chat'
            ? 'bg-card text-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground'
        "
        @click="seleccionarPestanaMovil('chat')"
        @keydown="onKeydownTabMovil"
      >
        Conversación
      </button>
      <button
        id="tab-catalogador-borrador"
        ref="tabBorrador"
        type="button"
        role="tab"
        aria-controls="panel-catalogador-borrador"
        :aria-selected="pestanaMovil === 'borrador'"
        :tabindex="pestanaMovil === 'borrador' ? 0 : -1"
        class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        :class="
          pestanaMovil === 'borrador'
            ? 'bg-card text-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground'
        "
        @click="seleccionarPestanaMovil('borrador')"
        @keydown="onKeydownTabMovil"
      >
        <span>Borrador</span>
        <span
          v-if="borrador && !ultimoResultado"
          class="rounded-full bg-brand-surface px-1.5 py-0.5 text-xs font-semibold tabular-nums text-brand-ink"
        >
          {{ borrador.componentes.length }}
        </span>
      </button>
    </div>

    <div class="grid min-h-0 flex-1 gap-4 lg:grid-cols-12">
      <div
        id="panel-catalogador-chat"
        role="tabpanel"
        aria-labelledby="tab-catalogador-chat"
        class="min-h-0 lg:col-span-5"
        :class="pestanaMovil === 'chat' ? 'block' : 'hidden lg:block'"
      >
        <CatalogadorChatPanel
          :mensajes="mensajes"
          :enviando="enviando"
          :error="error"
          :puede-reintentar="puedeReintentar"
          :envio-exitoso-tick="envioExitosoTick"
          :tiene-borrador="tieneBorrador"
          :confirmado="ultimoResultado !== null"
          :categorias="categoriasActivas"
          :categoria-inicial-id="categoriaInicialId"
          @enviar="enviarTurno"
          @reintentar="reintentarUltimoTurno"
          @reiniciar="reiniciarSesion"
          @update:categoria-inicial-id="establecerCategoriaInicial"
        />
      </div>

      <div
        id="panel-catalogador-borrador"
        role="tabpanel"
        aria-labelledby="tab-catalogador-borrador"
        class="min-h-0 lg:col-span-7"
        :class="pestanaMovil === 'borrador' ? 'block' : 'hidden lg:block'"
      >
        <CatalogadorBorradorPanel
          :borrador="borrador"
          :resumen-costeo="resumenCosteoVivo"
          :categorias="categoriasActivas"
          :enviando="enviando"
          :confirmando="confirmando"
          :error-confirmacion="errorConfirmacion"
          :errores-campos="erroresCampos"
          :ultimo-resultado="ultimoResultado"
          :advertencia-portada-post-confirmacion="advertenciaPortadaPostConfirmacion"
          :imagen-portada-preview="imagenPortadaPreview"
          :tiene-imagen-portada="tieneImagenPortada"
          :puede-deshacer-refinamiento="puedeDeshacerRefinamiento"
          @confirmar="confirmarCatalogacion"
          @agregar-componente="agregarComponente"
          @eliminar-componente="eliminarComponente"
          @aplicar-precio-sugerido="aplicarPrecioSugerido"
          @deshacer-refinamiento="deshacerUltimoRefinamiento"
          @establecer-portada="establecerImagenPortada"
          @quitar-portada="quitarImagenPortada"
          @nuevo-producto="reiniciarSesion"
          @actualizar-producto="actualizarProducto"
          @actualizar-componente="actualizarComponente"
        />
      </div>
    </div>
  </div>
</template>
