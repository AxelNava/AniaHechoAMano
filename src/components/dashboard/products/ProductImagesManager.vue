<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, shallowRef, useTemplateRef, watch } from "vue";
import { toast } from "vue-sonner";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-vue-next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { resolveProductImageUrl } from "@/services/products/productApi";
import { normalizeProductImages, useProductImages } from "@/composables/products/useProductImages";
import type { ProductImageItem } from "@/types/products/ProductDto";

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    titulo?: string;
    subtitulo?: string;
  }>(),
  {
    disabled: false,
    titulo: "Imágenes del producto",
    subtitulo: "Ordena con las flechas o arrastrando. Se aplica al guardar el producto.",
  },
);

const model = defineModel<ProductImageItem[]>({ default: [] });

const fileInput = useTemplateRef<HTMLInputElement>("fileInput");
const replaceInput = useTemplateRef<HTMLInputElement>("replaceInput");
const previewScroller = useTemplateRef<HTMLDivElement>("previewScroller");
const draggedIndex = shallowRef<number | null>(null);
const replaceTargetIndex = shallowRef<number | null>(null);
const syncSignature = shallowRef("");
const selectedImageIndex = shallowRef<number | null>(null);
const previewZoom = shallowRef(1);
const isPreviewPanning = shallowRef(false);
const previewPanStartX = shallowRef(0);
const previewPanStartY = shallowRef(0);
const previewScrollStartLeft = shallowRef(0);
const previewScrollStartTop = shallowRef(0);
const brokenImageIds = ref<Set<string>>(new Set());
const ultimaImagenEliminada = shallowRef<{ index: number; item: ProductImageItem } | null>(null);
const anuncioOrden = shallowRef("");

const minPreviewZoom = 1;
const maxPreviewZoom = 3;
const previewZoomStep = 0.25;
const doubleClickZoom = 2;
const keyboardPanStep = 64;

const { images, setImages, addImages, replaceImage, removeImage, moveImage } = useProductImages();

const imageSignature = (items: ProductImageItem[]) =>
  items
    .map((item) => `${item.id}:${item.orden}:${item.previewUrl}:${item.file?.name ?? ""}`)
    .join("|");

watch(
  model,
  (nextImages) => {
    const nextSignature = imageSignature(nextImages);
    if (nextSignature === syncSignature.value) return;

    syncSignature.value = nextSignature;
    setImages(nextImages);
    brokenImageIds.value = new Set();
    ultimaImagenEliminada.value = null;
  },
  { immediate: true, deep: true },
);

watch(
  images,
  (nextImages) => {
    const nextSignature = imageSignature(nextImages);
    if (nextSignature === syncSignature.value) return;

    syncSignature.value = nextSignature;
    model.value = nextImages;
  },
  { deep: true },
);

const hasImages = computed(() => images.value.length > 0);
const hasMultipleImages = computed(() => images.value.length > 1);
const selectedImage = computed(() =>
  selectedImageIndex.value === null ? null : (images.value[selectedImageIndex.value] ?? null),
);
const isPreviewOpen = computed(() => selectedImage.value !== null);
const isPreviewZoomed = computed(() => previewZoom.value > minPreviewZoom);
const selectedImageAlt = computed(() => selectedImage.value?.alt || "Vista ampliada del producto");
const previewPositionLabel = computed(() =>
  selectedImageIndex.value === null ? "" : `${selectedImageIndex.value + 1} / ${images.value.length}`,
);
const previousPreviewIndex = computed<number | null>(() => {
  if (selectedImageIndex.value === null) return null;
  for (let i = selectedImageIndex.value - 1; i >= 0; i -= 1) {
    const candidate = images.value[i];
    if (candidate && !brokenImageIds.value.has(candidate.id)) return i;
  }
  return null;
});
const nextPreviewIndex = computed<number | null>(() => {
  if (selectedImageIndex.value === null) return null;
  for (let i = selectedImageIndex.value + 1; i < images.value.length; i += 1) {
    const candidate = images.value[i];
    if (candidate && !brokenImageIds.value.has(candidate.id)) return i;
  }
  return null;
});
const canGoPrevious = computed(() => previousPreviewIndex.value !== null);
const canGoNext = computed(() => nextPreviewIndex.value !== null);
const previewZoomLabel = computed(() => `${Math.round(previewZoom.value * 100)}%`);
const previewContentStyle = computed(() => ({
  height: `${previewZoom.value * 100}%`,
  width: `${previewZoom.value * 100}%`,
}));
const previewScrollerClasses = computed(() => {
  if (!isPreviewZoomed.value) return "cursor-zoom-in select-none";
  return isPreviewPanning.value
    ? "cursor-grabbing select-none touch-none"
    : "cursor-grab select-none touch-none";
});

watch(
  () => images.value.length,
  (len) => {
    if (selectedImageIndex.value !== null && selectedImageIndex.value >= len) {
      selectedImageIndex.value = null;
    }
  },
);

const isBroken = (id: string) => brokenImageIds.value.has(id);

const markBroken = (id: string) => {
  const next = new Set(brokenImageIds.value);
  next.add(id);
  brokenImageIds.value = next;
};

const clearBroken = (id: string) => {
  if (!brokenImageIds.value.has(id)) return;
  const next = new Set(brokenImageIds.value);
  next.delete(id);
  brokenImageIds.value = next;
};

const normalizeZoom = (value: number) =>
  Math.min(maxPreviewZoom, Math.max(minPreviewZoom, Number(value.toFixed(2))));

const updatePreviewZoom = async (nextZoom: number, anchorClientX?: number, anchorClientY?: number) => {
  const scroller = previewScroller.value;
  const normalizedZoom = normalizeZoom(nextZoom);

  if (!scroller || normalizedZoom === previewZoom.value) return;

  const rect = scroller.getBoundingClientRect();
  const anchorX = anchorClientX === undefined ? rect.width / 2 : anchorClientX - rect.left;
  const anchorY = anchorClientY === undefined ? rect.height / 2 : anchorClientY - rect.top;
  const scrollWidth = Math.max(scroller.scrollWidth, 1);
  const scrollHeight = Math.max(scroller.scrollHeight, 1);
  const scrollRatioX = (scroller.scrollLeft + anchorX) / scrollWidth;
  const scrollRatioY = (scroller.scrollTop + anchorY) / scrollHeight;

  previewZoom.value = normalizedZoom;
  await nextTick();

  scroller.scrollLeft = scrollRatioX * scroller.scrollWidth - anchorX;
  scroller.scrollTop = scrollRatioY * scroller.scrollHeight - anchorY;
};

const zoomInPreview = () => {
  updatePreviewZoom(previewZoom.value + previewZoomStep);
};

const zoomOutPreview = () => {
  updatePreviewZoom(previewZoom.value - previewZoomStep);
};

const resetPreviewZoom = () => {
  previewZoom.value = 1;
  nextTick(() => {
    if (!previewScroller.value) return;

    previewScroller.value.scrollLeft = 0;
    previewScroller.value.scrollTop = 0;
  });
};

const removePreviewPanListeners = () => {
  document.removeEventListener("pointermove", handlePreviewPanMove);
  document.removeEventListener("pointerup", stopPreviewPan);
  document.removeEventListener("pointercancel", stopPreviewPan);
  document.removeEventListener("visibilitychange", stopPreviewPan);
  window.removeEventListener("blur", stopPreviewPan);
};

const stopPreviewPan = () => {
  removePreviewPanListeners();
  isPreviewPanning.value = false;
};

const openFilePicker = () => {
  if (props.disabled) return;
  fileInput.value?.click();
};

const openReplacePicker = (index: number) => {
  if (props.disabled) return;
  replaceTargetIndex.value = index;
  replaceInput.value?.click();
};

const handleFilesSelected = (event: Event) => {
  const input = event.target as HTMLInputElement;
  if (input.files) {
    const files = Array.from(input.files);
    const invalidCount = files.filter((file) => !file.type.startsWith("image/")).length;
    if (invalidCount > 0) {
      toast.error(
        invalidCount === 1
          ? "Se omitió 1 archivo porque no es una imagen compatible."
          : `Se omitieron ${invalidCount} archivos porque no son imágenes compatibles.`,
      );
    }
    ultimaImagenEliminada.value = null;
    addImages(input.files);
  }
  input.value = "";
};

const handleReplaceSelected = (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  const index = replaceTargetIndex.value;
  if (file && index !== null) {
    const previous = images.value[index];
    if (previous) clearBroken(previous.id);
    replaceImage(index, file);
  }
  replaceTargetIndex.value = null;
  input.value = "";
};

const handleRemoveImage = (index: number) => {
  if (props.disabled) return;
  const removed = images.value[index];
  if (!removed) return;

  ultimaImagenEliminada.value = { index, item: { ...removed } };
  removeImage(index);
};

const deshacerEliminarImagen = () => {
  const saved = ultimaImagenEliminada.value;
  if (!saved) return;

  const restoredItem: ProductImageItem = saved.item.file
    ? { ...saved.item, previewUrl: URL.createObjectURL(saved.item.file) }
    : { ...saved.item };

  clearBroken(restoredItem.id);
  const restored = [...images.value];
  const targetIndex = Math.min(saved.index, restored.length);
  restored.splice(targetIndex, 0, restoredItem);
  setImages(normalizeProductImages(restored));
  ultimaImagenEliminada.value = null;
};

const handleDragStart = (index: number) => {
  if (props.disabled) return;
  draggedIndex.value = index;
};

const handleDrop = (index: number) => {
  if (props.disabled || draggedIndex.value === null) return;
  moveImage(draggedIndex.value, index);
  draggedIndex.value = null;
};

const handleDragEnd = () => {
  draggedIndex.value = null;
};

const moveImageUp = (index: number) => {
  if (props.disabled || index <= 0) return;
  moveImage(index, index - 1);
  anuncioOrden.value =
    index - 1 === 0
      ? "Imagen movida al puesto 1 (portada del carrusel)."
      : `Imagen movida al puesto ${index}.`;
};

const moveImageDown = (index: number) => {
  if (props.disabled || index >= images.value.length - 1) return;
  moveImage(index, index + 1);
  anuncioOrden.value = `Imagen movida al puesto ${index + 2}.`;
};

const openImagePreview = (index: number) => {
  const image = images.value[index];
  if (!image || isBroken(image.id)) return;
  resetPreviewZoom();
  stopPreviewPan();
  selectedImageIndex.value = index;
};

const closeImagePreview = () => {
  resetPreviewZoom();
  stopPreviewPan();
  selectedImageIndex.value = null;
};

const goToPreviousPreview = () => {
  if (previousPreviewIndex.value === null) return;
  resetPreviewZoom();
  stopPreviewPan();
  selectedImageIndex.value = previousPreviewIndex.value;
};

const goToNextPreview = () => {
  if (nextPreviewIndex.value === null) return;
  resetPreviewZoom();
  stopPreviewPan();
  selectedImageIndex.value = nextPreviewIndex.value;
};

const onPreviewOpenChange = (open: boolean) => {
  if (!open) closeImagePreview();
};

const handlePreviewWheel = (event: WheelEvent) => {
  if (!event.ctrlKey) return;

  event.preventDefault();
  if (event.deltaY < 0) {
    updatePreviewZoom(previewZoom.value + previewZoomStep, event.clientX, event.clientY);
    return;
  }

  updatePreviewZoom(previewZoom.value - previewZoomStep, event.clientX, event.clientY);
};

const handlePreviewDoubleClick = (event: MouseEvent) => {
  if (isPreviewZoomed.value) {
    resetPreviewZoom();
    return;
  }
  updatePreviewZoom(doubleClickZoom, event.clientX, event.clientY);
};

const handlePreviewScrollerKeydown = (event: KeyboardEvent) => {
  if (!isPreviewZoomed.value || !previewScroller.value) return;

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    event.stopPropagation();
    previewScroller.value.scrollLeft -= keyboardPanStep;
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    event.stopPropagation();
    previewScroller.value.scrollLeft += keyboardPanStep;
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    event.stopPropagation();
    previewScroller.value.scrollTop -= keyboardPanStep;
  } else if (event.key === "ArrowDown") {
    event.preventDefault();
    event.stopPropagation();
    previewScroller.value.scrollTop += keyboardPanStep;
  }
};

const handlePreviewDialogKeydown = (event: KeyboardEvent) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;

  if (event.key === "ArrowLeft") {
    if (!canGoPrevious.value) return;
    event.preventDefault();
    goToPreviousPreview();
  } else if (event.key === "ArrowRight") {
    if (!canGoNext.value) return;
    event.preventDefault();
    goToNextPreview();
  } else if (event.key === "+" || event.key === "=") {
    event.preventDefault();
    zoomInPreview();
  } else if (event.key === "-") {
    event.preventDefault();
    zoomOutPreview();
  } else if (event.key === "0") {
    event.preventDefault();
    resetPreviewZoom();
  }
};

const handlePreviewPanStart = (event: PointerEvent) => {
  if (!isPreviewZoomed.value || event.button !== 0 || !event.isPrimary || !previewScroller.value) return;

  event.preventDefault();
  isPreviewPanning.value = true;
  previewPanStartX.value = event.clientX;
  previewPanStartY.value = event.clientY;
  previewScrollStartLeft.value = previewScroller.value.scrollLeft;
  previewScrollStartTop.value = previewScroller.value.scrollTop;

  document.addEventListener("pointermove", handlePreviewPanMove);
  document.addEventListener("pointerup", stopPreviewPan);
  document.addEventListener("pointercancel", stopPreviewPan);
  document.addEventListener("visibilitychange", stopPreviewPan);
  window.addEventListener("blur", stopPreviewPan);
};

const handlePreviewPanMove = (event: PointerEvent) => {
  if (!isPreviewPanning.value || !previewScroller.value) return;

  event.preventDefault();
  previewScroller.value.scrollLeft = previewScrollStartLeft.value - (event.clientX - previewPanStartX.value);
  previewScroller.value.scrollTop = previewScrollStartTop.value - (event.clientY - previewPanStartY.value);
};

const handleImageError = (event: Event, image: ProductImageItem) => {
  const fallbackUrl = image.existingUrl ? resolveProductImageUrl(image.existingUrl) : "";
  const element = event.target as HTMLImageElement;

  if (fallbackUrl && element.dataset.fallbackTried !== "true" && element.src !== fallbackUrl) {
    element.dataset.fallbackTried = "true";
    element.src = fallbackUrl;
    return;
  }

  markBroken(image.id);
};

onUnmounted(() => {
  stopPreviewPan();
});
</script>

<template>
  <section class="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
    <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-base font-semibold text-foreground">{{ titulo }}</h2>
        <p class="mt-1 text-xs leading-relaxed text-muted-foreground">
          {{ subtitulo }}
        </p>
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        :disabled="disabled"
        class="shrink-0 border border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-surface-hover"
        @click="openFilePicker"
      >
        <Plus class="size-4" aria-hidden="true" />
        <span>Agregar</span>
      </Button>
    </div>

    <input
      ref="fileInput"
      type="file"
      class="sr-only"
      tabindex="-1"
      accept="image/*"
      multiple
      :disabled="disabled"
      @change="handleFilesSelected"
    />

    <input
      ref="replaceInput"
      type="file"
      class="sr-only"
      tabindex="-1"
      accept="image/*"
      :disabled="disabled"
      @change="handleReplaceSelected"
    />

    <button
      v-if="!hasImages"
      type="button"
      :disabled="disabled"
      class="flex w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted/40 px-6 py-10 text-center transition-colors hover:border-brand-border hover:bg-brand-surface/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
      @click="openFilePicker"
    >
      <Upload class="mb-2 size-6 text-muted-foreground" aria-hidden="true" />
      <span class="text-sm font-semibold text-foreground">No hay imágenes agregadas</span>
      <span class="mt-1 text-xs text-muted-foreground">
        Selecciona una o varias fotos para el carrusel.
      </span>
    </button>

    <div v-else class="space-y-3">
      <article
        v-for="(image, index) in images"
        :key="image.id"
        :draggable="!disabled"
        class="group rounded-lg border border-border bg-muted/30 p-3 transition-colors hover:border-brand-border hover:bg-muted/60"
        :class="draggedIndex === index ? 'opacity-50' : ''"
        @dragstart="handleDragStart(index)"
        @dragover.prevent
        @drop.prevent="handleDrop(index)"
        @dragend="handleDragEnd"
      >
        <div class="flex items-start gap-2.5 sm:gap-3">
          <button
            type="button"
            :disabled="isBroken(image.id)"
            :aria-label="
              isBroken(image.id)
                ? `Imagen ${index + 1} no disponible`
                : `Ampliar ${image.isPrimary ? 'portada del carrusel' : `imagen ${index + 1}`}`
            "
            class="group/thumb relative h-20 w-20 shrink-0 overflow-hidden rounded-md border border-border bg-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-default"
            @click="openImagePreview(index)"
          >
            <div
              v-if="isBroken(image.id)"
              class="flex h-full w-full flex-col items-center justify-center gap-1 p-1.5 text-center text-muted-foreground"
            >
              <ImageOff class="size-5 shrink-0" aria-hidden="true" />
              <span class="text-xs leading-tight">Sin vista</span>
            </div>
            <img
              v-else
              :src="image.previewUrl"
              :alt="image.alt || `Imagen ${index + 1} del producto`"
              class="h-full w-full object-cover"
              @error="handleImageError($event, image)"
            />
            <span
              class="absolute left-1 top-1 rounded-full bg-black/75 px-1.5 py-0.5 text-xs font-semibold leading-none text-white tabular-nums"
            >
              {{ index + 1 }}
            </span>
            <span
              v-if="!isBroken(image.id)"
              class="absolute inset-x-0 bottom-0 bg-black/70 px-1.5 py-0.5 text-center text-xs font-medium text-white opacity-0 transition-opacity group-hover/thumb:opacity-100 group-focus-visible/thumb:opacity-100"
            >
              Ver
            </span>
          </button>

          <div class="flex shrink-0 flex-col gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              :disabled="disabled || index === 0"
              class="size-8"
              :aria-label="`Mover imagen ${index + 1} hacia arriba`"
              @click="moveImageUp(index)"
            >
              <ArrowUp class="size-3.5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              :disabled="disabled || index === images.length - 1"
              class="size-8"
              :aria-label="`Mover imagen ${index + 1} hacia abajo`"
              @click="moveImageDown(index)"
            >
              <ArrowDown class="size-3.5" aria-hidden="true" />
            </Button>
          </div>

          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-sm font-semibold text-foreground">
                {{ image.isPrimary ? "Portada del carrusel" : `Imagen ${index + 1}` }}
              </span>
              <span
                v-if="image.isPrimary"
                class="rounded-full bg-brand-surface px-2 py-0.5 text-xs font-medium text-brand-ink"
              >
                Principal
              </span>
            </div>

            <p v-if="isBroken(image.id)" class="mt-1 text-xs text-destructive">
              No se pudo cargar. Reemplázala o elimínala.
            </p>
            <p v-else-if="image.file?.name" class="mt-1 truncate text-xs text-muted-foreground">
              Nueva: {{ image.file.name }}
            </p>
          </div>
        </div>

        <div class="mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="disabled"
            :aria-label="`Cambiar imagen ${index + 1}`"
            @click="openReplacePicker(index)"
          >
            Cambiar imagen
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="disabled"
            :aria-label="`Eliminar imagen ${index + 1}`"
            class="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
            @click="handleRemoveImage(index)"
          >
            <Trash2 class="size-3.5" aria-hidden="true" />
            <span>Eliminar</span>
          </Button>
        </div>
      </article>
    </div>

    <p aria-live="polite" class="sr-only">{{ anuncioOrden }}</p>

    <div v-if="ultimaImagenEliminada"
      role="status"
      class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
    >
      <span>Imagen quitada (se aplicará al guardar).</span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        class="h-7 px-2 text-xs text-brand-ink hover:bg-brand-surface"
        @click="deshacerEliminarImagen"
      >
        <RotateCcw class="size-3.5" aria-hidden="true" />
        <span>Deshacer</span>
      </Button>
    </div>

    <Dialog :open="isPreviewOpen" @update:open="onPreviewOpenChange">
      <DialogContent
        class="flex h-[90dvh] max-h-[90dvh] w-[calc(100vw-1rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:w-full sm:max-w-5xl"
        @wheel="handlePreviewWheel"
        @keydown="handlePreviewDialogKeydown"
      >
        <DialogHeader class="shrink-0 border-b border-border px-5 py-3.5 pr-14">
          <div class="flex flex-wrap items-center gap-2">
            <DialogTitle class="text-base">{{ selectedImageAlt }}</DialogTitle>
            <span
              v-if="selectedImage?.isPrimary"
              class="rounded-full bg-brand-surface px-2.5 py-0.5 text-xs font-medium text-brand-ink"
            >
              Portada del carrusel
            </span>
          </div>
          <DialogDescription class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <span v-if="previewPositionLabel" class="font-medium tabular-nums text-foreground">
              Imagen {{ previewPositionLabel }}
            </span>
            <span aria-hidden="true">·</span>
            <span>Doble clic o usa los controles para acercar.</span>
          </DialogDescription>
        </DialogHeader>

        <div
          v-if="selectedImage"
          ref="previewScroller"
          tabindex="0"
          role="region"
          :aria-label="
            isPreviewZoomed
              ? 'Lienzo ampliado: usa las flechas o arrastra para recorrer la imagen'
              : 'Lienzo de imagen: haz doble clic para acercar'
          "
          class="min-h-0 flex-1 overflow-auto bg-viewer-canvas p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:p-5"
          :class="previewScrollerClasses"
          @pointerdown="handlePreviewPanStart"
          @dblclick="handlePreviewDoubleClick"
          @keydown="handlePreviewScrollerKeydown"
        >
          <div class="grid min-h-full min-w-full">
            <div class="m-auto shrink-0" :style="previewContentStyle">
              <img
                :src="selectedImage.previewUrl"
                :alt="selectedImageAlt"
                class="h-full w-full object-contain"
                draggable="false"
                @dragstart.prevent
                @error="handleImageError($event, selectedImage)"
              />
            </div>
          </div>
        </div>

        <div
          class="flex shrink-0 flex-wrap items-center gap-2 border-t border-border bg-card px-4 py-3"
          :class="hasMultipleImages ? 'justify-between' : 'justify-center'"
        >
          <div v-if="hasMultipleImages" class="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="min-h-10 sm:min-h-9"
              :disabled="!canGoPrevious"
              aria-label="Imagen anterior"
              @click="goToPreviousPreview"
            >
              <ChevronLeft class="size-4" aria-hidden="true" />
              <span class="hidden sm:inline">Anterior</span>
            </Button>
            <span
              aria-live="polite"
              class="min-w-12 text-center text-xs font-semibold tabular-nums text-muted-foreground"
            >
              {{ previewPositionLabel }}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="min-h-10 sm:min-h-9"
              :disabled="!canGoNext"
              aria-label="Imagen siguiente"
              @click="goToNextPreview"
            >
              <span class="hidden sm:inline">Siguiente</span>
              <ChevronRight class="size-4" aria-hidden="true" />
            </Button>
          </div>

          <div class="flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="min-h-10 sm:min-h-9"
              :disabled="!isPreviewZoomed"
              @click="zoomOutPreview"
            >
              <ZoomOut class="size-4" aria-hidden="true" />
              <span>Alejar</span>
            </Button>
            <span
              aria-live="polite"
              class="min-w-14 text-center text-sm font-semibold tabular-nums text-foreground"
            >
              {{ previewZoomLabel }}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="min-h-10 sm:min-h-9"
              :disabled="previewZoom >= maxPreviewZoom"
              @click="zoomInPreview"
            >
              <ZoomIn class="size-4" aria-hidden="true" />
              <span>Acercar</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="min-h-10 sm:min-h-9"
              :disabled="!isPreviewZoomed"
              @click="resetPreviewZoom"
            >
              <RotateCcw class="size-4" aria-hidden="true" />
              <span>Restablecer</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </section>
</template>
