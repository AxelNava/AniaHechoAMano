<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import AppHeader from "@/components/AppHeader.vue";
import AppFooter from "@/components/AppFooter.vue";
import PrimaryLogo from "@/components/PrimaryLogo.vue";
import SecondaryButton from "@/components/base/SecondaryButton.vue";
import ProductCard from "@/components/ProductCard.vue";
import defaultProductImage from "@/assets/images/default-product.jpg";
import { catalogApi } from "@/services/products/catalogApi";
import { resolveProductBinaryUrl } from "@/services/products/productApi";
import { catalogConfig } from "@/config/catalog";
import type { CatalogProductDto } from "@/types/products/catalogProductDto";

const products = ref<CatalogProductDto[]>([]);
const isLoading = ref(true);
const hasLoadError = ref(false);

const normalizeCategory = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

const categorySlugFor = (categoryName: string) => {
  const normalizedCategory = normalizeCategory(categoryName);

  return Object.values(catalogConfig).find((config) =>
    config.categorias.some((category) => normalizeCategory(category) === normalizedCategory),
  )?.slug;
};

const featuredProducts = computed(() =>
  products.value.filter((product) => categorySlugFor(product.categoria)).slice(0, 6),
);

const productTags = (product: CatalogProductDto): Record<string, string> => {
  const tags: Record<string, string> = {};

  if (product.categoria) {
    tags.CATEGORIA = product.categoria;
  }

  product.tags_por_producto.forEach((tag, index) => {
    tags[`TAG_${index}`] = tag;
  });

  return tags;
};

const productImage = (product: CatalogProductDto) => {
  const cover = product.imagenes?.find((image) => image.es_portada) ?? product.imagenes?.[0];

  return cover?.binario_url ? resolveProductBinaryUrl(cover.binario_url) : defaultProductImage;
};

const productDescription = (product: CatalogProductDto) => {
  const description = product.descripcion?.trim() ?? "";

  if (!description) {
    return "Creación artesanal hecha con dedicación y amor al detalle.";
  }

  return description.length > 120 ? `${description.slice(0, 120)}...` : description;
};

const productUrl = (product: CatalogProductDto) => {
  const slug = categorySlugFor(product.categoria);

  return slug ? `/categoria/${slug}/producto/${product.id}` : "/categoria/adornos-de-fiesta";
};

const loadFeaturedProducts = async () => {
  isLoading.value = true;
  hasLoadError.value = false;

  try {
    const response = await catalogApi.getCatalogProducts({ limit: 6, page: 1 });
    products.value = response.data;
  } catch {
    hasLoadError.value = true;
  } finally {
    isLoading.value = false;
  }
};

onMounted(() => {
  void loadFeaturedProducts();
});
</script>

<template>
  <div class="grid min-h-screen grid-rows-[auto_1fr_auto] overflow-x-clip bg-background text-foreground">
    <AppHeader />

    <main id="main-content">
      <section
        class="border-b border-brand-border bg-brand-surface px-4 py-16 text-center sm:px-6 sm:py-20 lg:py-24"
        aria-labelledby="welcome-title"
      >
        <div class="mx-auto flex max-w-4xl flex-col items-center">
          <h1 id="welcome-title" class="sr-only">Ania Hecho a Mano</h1>
          <div class="hero-logo w-full max-w-[32rem]" aria-hidden="true">
            <PrimaryLogo :is-main-title="true" />
          </div>
          <p
            class="mt-7 max-w-[48ch] text-pretty text-lg leading-8 text-brand-ink/85 sm:text-xl sm:leading-9"
          >
            Creaciones únicas y personalizadas hechas a mano para tus celebraciones, resueltas bajo
            cotización previa.
          </p>
          <div
            class="mt-8 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row sm:gap-4"
          >
            <SecondaryButton url="/pedido" :selected="true">
              Solicitar cotización
            </SecondaryButton>
            <SecondaryButton url="#productos">
              Ver productos
            </SecondaryButton>
          </div>

          <nav
            aria-label="Líneas artesanales"
            class="mt-10 flex flex-wrap justify-center gap-2.5 lg:hidden"
          >
            <RouterLink
              v-for="category in Object.values(catalogConfig)"
              :key="category.slug"
              :to="`/categoria/${category.slug}`"
              class="rounded-full border border-brand-border bg-card px-4 py-2 font-sans text-sm font-medium text-brand-ink shadow-xs transition-[background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-brand-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {{ category.titulo }}
            </RouterLink>
          </nav>

          <p class="mt-6 font-sans text-xs font-medium tracking-wide text-brand-ink/75">
            Idea o referencia · Cotización a medida · Entrega local coordinada
          </p>
        </div>
      </section>

      <section
        id="productos"
        class="scroll-mt-24 px-4 py-16 sm:px-6 sm:py-20 lg:py-24"
        aria-labelledby="products-title"
        :aria-busy="isLoading"
      >
        <div class="mx-auto max-w-7xl">
          <div class="mx-auto max-w-2xl text-center">
            <h2 id="products-title" class="font-dancing text-4xl text-brand-ink sm:text-5xl">
              Nuestros productos
            </h2>
            <p class="mt-4 text-pretty text-lg leading-8 text-muted-foreground">
              Algunas creaciones del taller que podemos adaptar a tu celebración o tomar como punto
              de partida para un diseño a medida.
            </p>
          </div>

          <span v-if="isLoading" class="sr-only" role="status">
            Cargando productos destacados…
          </span>

          <div
            v-if="isLoading"
            class="mt-12 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3"
            aria-hidden="true"
          >
            <div
              v-for="index in 6"
              :key="index"
              class="motion-safe:animate-pulse overflow-hidden rounded-2xl border border-border bg-card"
            >
              <div class="aspect-video bg-brand-surface/70" />
              <div class="space-y-3 p-6">
                <div class="h-6 w-3/4 rounded bg-brand-surface/70" />
                <div class="h-4 w-full rounded bg-muted" />
                <div class="h-4 w-2/3 rounded bg-muted" />
                <div class="flex gap-2 pt-2">
                  <div class="h-8 w-24 rounded-full bg-brand-surface/70" />
                  <div class="h-8 w-20 rounded-full bg-brand-surface/70" />
                </div>
              </div>
            </div>
          </div>

          <div
            v-else-if="featuredProducts.length > 0"
            class="mt-12 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3"
          >
            <ProductCard
              v-for="product in featuredProducts"
              :key="product.id"
              :title="product.nombre"
              :tags="productTags(product)"
              :image-src="productImage(product)"
              :url-target="productUrl(product)"
              class-name="h-full"
              :aria-label="`Ver detalles de ${product.nombre}`"
            >
              {{ productDescription(product) }}
            </ProductCard>
          </div>

          <div
            v-else
            class="mt-12 flex flex-col items-center rounded-2xl border border-brand-border bg-brand-surface/60 px-6 py-12 text-center"
            role="status"
            aria-live="polite"
          >
            <p class="text-xl font-medium text-brand-ink">
              {{
                hasLoadError
                  ? "No pudimos cargar los productos."
                  : "No hay productos para mostrar todavía."
              }}
            </p>
            <p class="mt-2 max-w-md text-muted-foreground">
              {{
                hasLoadError
                  ? "Puedes intentarlo de nuevo o contarnos directamente tu idea para cotizar tu encargo."
                  : "Mientras sumamos nuevas piezas al catálogo, puedes contarnos tu idea para cotizar tu encargo."
              }}
            </p>
            <div class="mt-6 flex flex-wrap justify-center gap-3">
              <button
                v-if="hasLoadError"
                type="button"
                class="inline-flex cursor-pointer items-center justify-center rounded-3xl border-2 border-brand-cta bg-brand-cta px-6 py-3 font-sans text-sm font-medium text-brand-cta-foreground transition-[background-color,border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-brand-cta-hover hover:bg-brand-cta-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/35"
                @click="loadFeaturedProducts"
              >
                Reintentar
              </button>
              <SecondaryButton url="/pedido" :selected="!hasLoadError">
                Solicitar cotización
              </SecondaryButton>
            </div>
          </div>
        </div>
      </section>

      <section
        id="como-funciona"
        class="border-t border-brand-border bg-brand-surface/55 px-4 py-16 sm:px-6 sm:py-20"
        aria-labelledby="how-it-works-title"
      >
        <div class="mx-auto max-w-5xl text-center">
          <h2 id="how-it-works-title" class="font-dancing text-4xl text-brand-ink sm:text-5xl">
            Cómo funciona tu encargo
          </h2>
          <p class="mx-auto mt-4 max-w-[54ch] text-pretty text-base leading-7 text-brand-ink/85 sm:text-lg">
            Si tienes una idea o foto de referencia, no hace falta que esté publicada en el catálogo:
            cada encargo personalizado se revisa contigo antes de confirmar precio y fecha.
          </p>

          <ol class="mt-10 grid grid-cols-1 gap-6 text-left md:grid-cols-3">
            <li class="rounded-2xl border border-brand-border bg-card p-6 shadow-xs">
              <span
                class="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-surface font-sans text-sm font-semibold text-brand-ink"
              >
                1
              </span>
              <h3 class="mt-4 font-sans text-base font-semibold text-brand-ink">
                Comparte tu idea o referencia
              </h3>
              <p class="mt-2 text-sm leading-6 text-muted-foreground">
                Elige una pieza como base o cuéntanos tu ocasión, colores y fotos de referencia en
                el formulario de pedido.
              </p>
            </li>
            <li class="rounded-2xl border border-brand-border bg-card p-6 shadow-xs">
              <span
                class="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-surface font-sans text-sm font-semibold text-brand-ink"
              >
                2
              </span>
              <h3 class="mt-4 font-sans text-base font-semibold text-brand-ink">
                Ania revisa disponibilidad y cotiza
              </h3>
              <p class="mt-2 text-sm leading-6 text-muted-foreground">
                Validamos la personalización, el tiempo de elaboración y te enviamos la cotización
                antes de confirmar.
              </p>
            </li>
            <li class="rounded-2xl border border-brand-border bg-card p-6 shadow-xs">
              <span
                class="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-surface font-sans text-sm font-semibold text-brand-ink"
              >
                3
              </span>
              <h3 class="mt-4 font-sans text-base font-semibold text-brand-ink">
                Elaboración y entrega local
              </h3>
              <p class="mt-2 text-sm leading-6 text-muted-foreground">
                Una vez acordada la fecha, preparamos tu pieza a mano y coordinamos la entrega local
                directamente contigo.
              </p>
            </li>
          </ol>

          <div class="mt-10 flex flex-col justify-center gap-3 sm:flex-row sm:gap-4">
            <SecondaryButton url="/pedido" :selected="true">
              Solicitar cotización
            </SecondaryButton>
            <SecondaryButton url="/categoria/adornos-de-fiesta">
              Explorar el catálogo
            </SecondaryButton>
          </div>
        </div>
      </section>
    </main>

    <AppFooter />
  </div>
</template>

<style scoped>
.hero-logo :deep(.animated-logo) {
  display: block;
  width: 100%;
  height: auto;
}
</style>
