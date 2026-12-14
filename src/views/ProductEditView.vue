<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import { toast } from "vue-sonner";
import { AlertCircle, ChevronRight, RefreshCw, Save } from "lucide-vue-next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CategoriesApi } from "@/services/categories/categoriesApi";
import {
  getProductImageBinaryUrl,
  ProductApi,
  resolveProductBinaryUrl,
  resolveProductImageUrl,
} from "@/services/products/productApi";
import ProductImagesManager from "@/components/dashboard/products/ProductImagesManager.vue";
import ProductComponentsManager from "@/components/dashboard/products/ProductComponentsManager.vue";
import type { ProductDto, ProductImageItem } from "@/types/products/ProductDto";
import type { ComponentsDto } from "@/types/products/ComponentsDto";
import { normalizeProductImages } from "@/composables/products/useProductImages";
import { serializarComponentes } from "@/composables/products/useProductComponents";
import {
  esMontoValidoDosDecimales,
  normalizarMontoAlSalir,
  redondearMontoDosDecimales,
  sanitizarMontoDosDecimales,
} from "@/utils/currencyInput";

const router = useRouter();
const route = useRoute();

const categoriesApi = new CategoriesApi();
const productApi = new ProductApi();

const loading = shallowRef(false);
const saving = shallowRef(false);
const productLoaded = shallowRef(false);
const loadError = shallowRef("");
const submitError = shallowRef("");
const nameTouched = shallowRef(false);
const categoriesError = shallowRef("");
const loadingCategories = shallowRef(false);
const productId = shallowRef<number>(0);
const productImages = ref<ProductImageItem[]>([]);
const originalImageIds = ref<number[]>([]);
const productComponents = ref<ComponentsDto[]>([]);
const initialSnapshot = shallowRef("");
const showDiscardDialog = shallowRef(false);
const allowNextLeave = shallowRef(false);
const pendingLeavePath = shallowRef<string | null>(null);
const formRef = useTemplateRef<HTMLFormElement>("formRef");

const product = ref({
  name: "",
  description: "",
  price: 0 as number | string,
  categoryId: null as number | null,
  activo: true,
  permite_modificaciones: false,
  requiere_anticipo: false,
});

const categories = ref<{ id: number; nombre: string }[]>([]);

const computeSnapshot = () =>
  JSON.stringify({
    product: { ...product.value, price: Number(product.value.price) },
    components: productComponents.value.map((c) => `${c.componente_id}:${c.cantidad}`),
    images: productImages.value.map(
      (img) =>
        `${img.id}:${img.orden}:${img.existingUrl ?? ""}:${img.file?.name ?? ""}:${img.file?.size ?? ""}:${img.file?.lastModified ?? ""}`,
    ),
  });

const isDirty = computed(
  () => initialSnapshot.value !== "" && computeSnapshot() !== initialSnapshot.value,
);

const priceInvalid = computed(() => !esMontoValidoDosDecimales(product.value.price));

const onPriceInput = (event: Event) => {
  const input = event.target as HTMLInputElement | null;
  if (!input) return;
  const limpio = sanitizarMontoDosDecimales(input.value);
  if (input.value !== limpio) {
    input.value = limpio;
  }
  product.value.price = limpio;
};

const onPriceBlur = () => {
  product.value.price = normalizarMontoAlSalir(product.value.price);
};

const nameInvalid = computed(() => nameTouched.value && !product.value.name.trim());

const syncProductFromData = (data: ProductDto) => {
  product.value = {
    name: data.nombre,
    description: data.descripcion || "",
    price: redondearMontoDosDecimales(Number(data.precio_base)),
    categoryId: data.categoria_id,
    activo: data.activo ?? true,
    permite_modificaciones: data.permite_modificaciones ?? false,
    requiere_anticipo: data.requiere_anticipo ?? false,
  };
  productComponents.value = (data.componentes ?? []).map((componente) => ({
    componente_id: componente.componente_id,
    cantidad: Number(componente.cantidad),
  }));
  productImages.value = normalizeProductImages(
    [...(data.imagenes || [])]
      .sort((first, second) => first.orden - second.orden)
      .map((image) => ({
        id: image.id ? String(image.id) : image.url,
        previewUrl: image.binario_url
          ? resolveProductBinaryUrl(image.binario_url)
          : image.id
            ? getProductImageBinaryUrl(data.id, image.id)
            : resolveProductImageUrl(image.url),
        existingUrl: image.url,
        alt: image.alt,
        orden: image.orden,
        isPrimary: image.orden === 0,
      })),
  );
  originalImageIds.value = (data.imagenes || [])
    .map((image) => image.id)
    .filter((id): id is number => typeof id === "number");
  productLoaded.value = true;
  loadError.value = "";
  submitError.value = "";
  nameTouched.value = false;
  initialSnapshot.value = computeSnapshot();
};

const extractErrorMessage = (err: unknown, fallback: string) => {
  if (typeof err === "object" && err !== null) {
    const maybeAxios = err as {
      response?: { data?: { message?: string | string[]; error?: string } };
      message?: string;
    };
    const apiMessage = maybeAxios.response?.data?.message;
    if (Array.isArray(apiMessage) && apiMessage.length > 0) {
      return apiMessage.join(". ");
    }
    if (typeof apiMessage === "string" && apiMessage.trim()) {
      return apiMessage;
    }
    if (typeof maybeAxios.response?.data?.error === "string" && maybeAxios.response.data.error.trim()) {
      return maybeAxios.response.data.error;
    }
    if (typeof maybeAxios.message === "string" && maybeAxios.message.trim()) {
      return maybeAxios.message;
    }
  }
  return fallback;
};

const fetchProduct = async (id: number) => {
  loading.value = true;
  loadError.value = "";
  try {
    const data = await productApi.getProductById(id);
    if (!data) {
      throw new Error("Producto no encontrado");
    }

    syncProductFromData(data);
  } catch (err) {
    productLoaded.value = false;
    loadError.value = extractErrorMessage(err, "Producto no encontrado");
  } finally {
    loading.value = false;
  }
};

const fetchCategories = async () => {
  loadingCategories.value = true;
  categoriesError.value = "";
  try {
    categories.value = await categoriesApi.getCategories();
  } catch (err) {
    categoriesError.value = extractErrorMessage(
      err,
      "No pudimos cargar las categorías. Intenta nuevamente.",
    );
  } finally {
    loadingCategories.value = false;
  }
};

const updateProduct = async () => {
  if (saving.value || loading.value || !productLoaded.value) return;

  nameTouched.value = true;
  submitError.value = "";

  if (!product.value.name.trim()) {
    submitError.value = "Ingresa un nombre válido para el producto.";
    return;
  }

  if (product.value.categoryId === null) {
    submitError.value = "Selecciona una categoría antes de guardar.";
    return;
  }

  if (priceInvalid.value) {
    submitError.value = "El precio base debe ser un número igual o mayor a 0 con máximo 2 decimales.";
    return;
  }

  saving.value = true;
  try {
    const formData = new FormData();
    formData.append("nombre", product.value.name);
    formData.append("descripcion", product.value.description);
    formData.append("precio_base", String(Number(product.value.price)));
    formData.append("categoria_id", String(product.value.categoryId));
    formData.append("activo", String(product.value.activo));
    formData.append("permite_modificaciones", String(product.value.permite_modificaciones));
    formData.append("requiere_anticipo", String(product.value.requiere_anticipo));
    // El backend hace full-replace de la receta: hay que enviar SIEMPRE la
    // receta actual completa (enviar [] la borraría en cada guardado).
    formData.append("componentes", serializarComponentes(productComponents.value));

    const existingImages = productImages.value
      .filter((image) => image.existingUrl && !image.file)
      .map((image, index) => ({
        id: Number.isNaN(Number(image.id)) ? undefined : Number(image.id),
        url: image.existingUrl,
        alt: image.alt,
        orden: index,
      }));
    const currentExistingIds = new Set(existingImages.map((image) => image.id).filter(Boolean));
    const deletedImageIds = originalImageIds.value.filter((id) => !currentExistingIds.has(id));

    formData.append("imagenes_existentes", JSON.stringify(existingImages));
    deletedImageIds.forEach((id) => {
      formData.append("imagenes_eliminadas", String(id));
    });

    productImages.value.forEach((image, index) => {
      if (image.file) {
        formData.append("imagenes", image.file);
        formData.append("imagenes_orden", String(index));
      }
    });

    const result = await productApi.updateProductWithImages(productId.value, formData);

    if (!result) {
      throw new Error("No recibimos confirmación del servidor al guardar el producto.");
    }

    syncProductFromData(result);
    toast.success("Producto actualizado exitosamente");
  } catch (err) {
    const detail = extractErrorMessage(err, "No se pudo actualizar el producto. Verifica los datos e intenta de nuevo.");
    submitError.value = detail;
    toast.error(detail);
  } finally {
    saving.value = false;
  }
};

const navigateBackOrList = () => {
  if (typeof window !== "undefined" && window.history.state?.back) {
    router.back();
    return;
  }
  router.push("/admin/products");
};

const handleCancel = () => {
  if (isDirty.value) {
    pendingLeavePath.value = null;
    showDiscardDialog.value = true;
    return;
  }
  navigateBackOrList();
};

const confirmDiscard = () => {
  showDiscardDialog.value = false;
  allowNextLeave.value = true;
  if (pendingLeavePath.value) {
    const target = pendingLeavePath.value;
    pendingLeavePath.value = null;
    router.push(target);
    return;
  }
  navigateBackOrList();
};

const handleBeforeUnload = (event: BeforeUnloadEvent) => {
  if (!isDirty.value || saving.value) return;
  event.preventDefault();
  event.returnValue = "";
};

const handleKeydown = (event: KeyboardEvent) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    if (
      saving.value ||
      loading.value ||
      !productLoaded.value ||
      showDiscardDialog.value ||
      document.querySelector('[role="dialog"]')
    ) {
      return;
    }
    formRef.value?.requestSubmit();
  }
};

if (typeof onBeforeRouteLeave === "function") {
  onBeforeRouteLeave((to) => {
    if (allowNextLeave.value || !isDirty.value || saving.value) {
      allowNextLeave.value = false;
      return true;
    }
    pendingLeavePath.value = to.fullPath;
    showDiscardDialog.value = true;
    return false;
  });
}

onMounted(() => {
  productId.value = Number(route.params.id);
  fetchCategories();
  fetchProduct(productId.value);
  window.addEventListener("beforeunload", handleBeforeUnload);
  window.addEventListener("keydown", handleKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener("beforeunload", handleBeforeUnload);
  window.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <div class="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:px-6">
    <nav aria-label="Ruta de navegación" class="mb-3 flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
      <router-link
        to="/admin/products"
        class="shrink-0 transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
      >
        Productos
      </router-link>
      <ChevronRight class="size-4 shrink-0" aria-hidden="true" />
      <span class="min-w-0 truncate font-medium text-foreground">
        {{ product.name || "Editar producto" }}
      </span>
    </nav>

    <div
      class="sticky top-[7.25rem] z-30 -mx-4 mb-6 border-b border-border bg-background/95 px-4 py-3.5 backdrop-blur-sm sm:-mx-6 sm:px-6 md:top-16"
    >
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="min-w-[min(100%,14rem)] flex-1">
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="truncate text-2xl font-bold tracking-tight text-foreground">
              {{ product.name || "Editar producto" }}
            </h1>
            <span
              v-if="!loading && productLoaded"
              aria-live="polite"
              class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
              :class="
                isDirty
                  ? 'bg-brand-surface text-brand-ink'
                  : 'bg-muted text-muted-foreground'
              "
            >
              {{ isDirty ? "Cambios sin guardar" : "Al día" }}
            </span>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <label
            v-if="!loading && productLoaded"
            for="activo"
            class="inline-flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted/60"
          >
            <span class="relative inline-flex items-center">
              <input
                id="activo"
                v-model="product.activo"
                type="checkbox"
                role="switch"
                :aria-checked="product.activo"
                :disabled="saving"
                class="peer sr-only"
              />
              <span
                class="h-5 w-9 rounded-full bg-muted-foreground/30 transition-colors peer-checked:bg-brand-cta peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background peer-disabled:opacity-50"
              />
              <span
                class="pointer-events-none absolute left-0.5 top-0.5 size-4 rounded-full bg-background shadow-xs transition-transform peer-checked:translate-x-4"
              />
            </span>
            <span>{{ product.activo ? "Producto activo" : "Oculto en catálogo" }}</span>
          </label>

          <Button
            type="button"
            variant="ghost"
            :disabled="saving"
            @click="handleCancel"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="product-edit-form"
            title="Guardar cambios (Ctrl+S)"
            :disabled="saving || loading || !productLoaded"
            class="bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta-hover"
          >
            <Save class="size-4" aria-hidden="true" />
            <span>{{ saving ? "Guardando..." : "Guardar cambios" }}</span>
          </Button>
        </div>
      </div>
    </div>

    <div
      v-if="submitError && productLoaded"
      role="alert"
      aria-live="assertive"
      class="mb-6 flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-sm text-destructive"
    >
      <AlertCircle class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{{ submitError }}</span>
    </div>

    <div
      v-if="loading"
      role="status"
      aria-busy="true"
      aria-label="Cargando producto"
      class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]"
    >
      <div class="min-w-0 space-y-6 rounded-xl border border-border bg-card p-6 sm:p-8">
        <div class="grid gap-6 sm:grid-cols-2">
          <div class="h-16 animate-pulse rounded-md bg-muted" />
          <div class="h-16 animate-pulse rounded-md bg-muted" />
        </div>
        <div class="h-32 animate-pulse rounded-md bg-muted" />
        <div class="h-16 animate-pulse rounded-md bg-muted sm:w-1/2" />
        <div class="h-40 animate-pulse rounded-lg bg-muted" />
      </div>
      <div class="h-80 animate-pulse rounded-xl border border-border bg-card p-5" />
    </div>

    <div
      v-else-if="loadError && !productLoaded"
      role="alert"
      class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-destructive/40 bg-destructive/10 p-5 text-destructive"
    >
      <div class="flex items-center gap-3">
        <AlertCircle class="size-5 shrink-0" aria-hidden="true" />
        <p class="text-sm font-medium">{{ loadError }}</p>
      </div>
      <div class="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" @click="fetchProduct(productId)">
          <RefreshCw class="size-4" aria-hidden="true" />
          Reintentar
        </Button>
        <Button type="button" variant="ghost" size="sm" @click="router.push('/admin/products')">
          Volver a productos
        </Button>
      </div>
    </div>

    <form
      v-else
      ref="formRef"
      id="product-edit-form"
      class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]"
      @submit.prevent="updateProduct"
    >
      <div class="min-w-0 space-y-6 rounded-xl border border-border bg-card p-6 shadow-xs sm:p-8">
        <div class="grid gap-6 sm:grid-cols-2">
          <div>
            <label for="product-name" class="mb-1.5 block text-sm font-medium text-foreground">
              Nombre
            </label>
            <input
              id="product-name"
              v-model="product.name"
              required
              :disabled="saving"
              :aria-invalid="nameInvalid"
              :aria-describedby="nameInvalid ? 'product-name-error' : undefined"
              class="w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50"
              :class="
                nameInvalid
                  ? 'border-destructive focus-visible:border-destructive focus-visible:ring-destructive'
                  : 'border-input focus-visible:border-ring focus-visible:ring-ring'
              "
              @blur="nameTouched = true"
            />
            <p
              v-if="nameInvalid"
              id="product-name-error"
              role="alert"
              class="mt-1 text-xs text-destructive"
            >
              Ingresa un nombre válido para el producto.
            </p>
          </div>

          <div>
            <label for="product-price" class="mb-1.5 block text-sm font-medium text-foreground">
              Precio base
            </label>
            <div class="relative">
              <span
                class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground"
                aria-hidden="true"
              >
                $
              </span>
              <input
                id="product-price"
                :value="product.price"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                required
                :disabled="saving"
                :aria-invalid="priceInvalid"
                :aria-describedby="priceInvalid ? 'product-price-error' : undefined"
                class="w-full rounded-md border bg-background py-2 pl-7 pr-3 text-sm tabular-nums text-foreground transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50"
                :class="
                  priceInvalid
                    ? 'border-destructive focus-visible:border-destructive focus-visible:ring-destructive'
                    : 'border-input focus-visible:border-ring focus-visible:ring-ring'
                "
                @input="onPriceInput"
                @blur="onPriceBlur"
              />
            </div>
            <p
              v-if="priceInvalid"
              id="product-price-error"
              role="alert"
              class="mt-1 text-xs text-destructive"
            >
              Ingresa un precio igual o mayor a 0 (máximo 2 decimales).
            </p>
          </div>
        </div>

        <div>
          <label for="product-description" class="mb-1.5 block text-sm font-medium text-foreground">
            Descripción
          </label>
          <textarea
            id="product-description"
            v-model="product.description"
            rows="5"
            :disabled="saving"
            class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>

        <div class="sm:max-w-sm">
          <label for="product-category" class="mb-1.5 block text-sm font-medium text-foreground">
            Categoría
          </label>
          <select
            id="product-category"
            v-model="product.categoryId"
            required
            :disabled="saving || loadingCategories"
            :aria-invalid="!!categoriesError"
            :aria-describedby="categoriesError ? 'product-category-error' : undefined"
            class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground transition-colors focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option :value="null" disabled>
              {{ loadingCategories ? "Cargando categorías..." : "Seleccionar categoría" }}
            </option>
            <option v-for="cat in categories" :key="cat.id" :value="cat.id">
              {{ cat.nombre }}
            </option>
          </select>
          <div
            v-if="categoriesError"
            id="product-category-error"
            role="alert"
            class="mt-2 flex items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            <span>{{ categoriesError }}</span>
            <Button type="button" variant="outline" size="sm" @click="fetchCategories">
              Reintentar
            </Button>
          </div>
        </div>

        <fieldset class="min-w-0 rounded-xl border border-border bg-muted/40 p-5">
          <legend class="px-1.5 text-sm font-semibold text-foreground">Políticas del producto</legend>
          <p class="mb-4 text-sm text-muted-foreground">
            Define qué solicitudes y condiciones debe considerar Ania al gestionar este producto.
          </p>
          <div class="space-y-4">
            <div class="flex items-start gap-3">
              <input
                id="permite-modificaciones"
                v-model="product.permite_modificaciones"
                type="checkbox"
                :disabled="saving"
                aria-describedby="permite-modificaciones-ayuda"
                class="mt-1 size-4 cursor-pointer rounded border-input accent-brand-cta focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
              />
              <div>
                <label
                  for="permite-modificaciones"
                  class="cursor-pointer text-sm font-medium text-foreground"
                >
                  Permite solicitudes de modificación
                </label>
                <p id="permite-modificaciones-ayuda" class="mt-1 text-sm text-muted-foreground">
                  Los clientes podrán solicitar cambios; la solicitud se revisará y cotizará antes de
                  confirmar precio o fecha.
                </p>
              </div>
            </div>
            <div class="flex items-start gap-3">
              <input
                id="requiere-anticipo"
                v-model="product.requiere_anticipo"
                type="checkbox"
                :disabled="saving"
                aria-describedby="requiere-anticipo-ayuda"
                class="mt-1 size-4 cursor-pointer rounded border-input accent-brand-cta focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
              />
              <div>
                <label
                  for="requiere-anticipo"
                  class="cursor-pointer text-sm font-medium text-foreground"
                >
                  Requiere anticipo
                </label>
                <p id="requiere-anticipo-ayuda" class="mt-1 text-sm text-muted-foreground">
                  La confirmación del pedido queda sujeta a recibir un anticipo.
                </p>
              </div>
            </div>
          </div>
        </fieldset>

        <ProductComponentsManager
          v-model="productComponents"
          :nombre-producto="product.name"
          :disabled="saving"
        />
      </div>

      <aside class="min-w-0 lg:sticky lg:top-36 lg:self-start">
        <ProductImagesManager v-model="productImages" :disabled="saving" />
      </aside>
    </form>

    <Dialog :open="showDiscardDialog" @update:open="(val) => (showDiscardDialog = val)">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Descartar los cambios sin guardar?</DialogTitle>
          <DialogDescription>
            Hiciste modificaciones en este producto que todavía no se guardaron. Si sales ahora,
            esos cambios se perderán.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" @click="showDiscardDialog = false">
            Seguir editando
          </Button>
          <Button type="button" variant="destructive" @click="confirmDiscard">
            Descartar cambios
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
