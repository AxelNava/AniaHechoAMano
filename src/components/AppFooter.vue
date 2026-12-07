<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { catalogConfig } from '@/config/catalog'

const SLOGAN =
  'Encargos artesanales personalizados para celebraciones y regalos, elaborados a mano bajo cotización previa.'

const categories = Object.values(catalogConfig)
const currentYear = new Date().getFullYear()
</script>

<template>
  <footer
    class="border-t border-brand-border bg-brand-cta px-6 py-12 font-sans text-brand-cta-foreground dark:border-border dark:bg-card dark:text-card-foreground sm:px-12 lg:px-20"
  >
    <div class="mx-auto grid max-w-7xl grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
      <div class="space-y-3 sm:col-span-2 lg:col-span-1">
        <RouterLink
          to="/"
          class="inline-block font-dancing text-4xl font-normal text-brand-cta-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cta-foreground/70 dark:text-brand-ink dark:focus-visible:ring-ring"
        >
          Ania Hecho a Mano
        </RouterLink>
        <p class="max-w-[38ch] text-pretty text-sm leading-6 text-brand-cta-foreground/85 dark:text-muted-foreground">
          {{ SLOGAN }}
        </p>
      </div>

      <nav aria-label="Categorías del catálogo">
        <h3 class="text-base font-semibold text-brand-cta-foreground dark:text-brand-ink">
          Catálogo
        </h3>
        <ul class="mt-3 space-y-2 text-sm">
          <li v-for="category in categories" :key="category.slug">
            <RouterLink
              :to="`/categoria/${category.slug}`"
              class="inline-block rounded-sm text-brand-cta-foreground/85 transition-colors hover:text-brand-cta-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cta-foreground/70 dark:text-muted-foreground dark:hover:text-brand-ink dark:focus-visible:ring-ring"
            >
              {{ category.titulo }}
            </RouterLink>
          </li>
        </ul>
      </nav>

      <nav aria-label="Encargos e información">
        <h3 class="text-base font-semibold text-brand-cta-foreground dark:text-brand-ink">
          Encargos
        </h3>
        <ul class="mt-3 space-y-2 text-sm">
          <li>
            <RouterLink
              to="/pedido"
              class="inline-block rounded-sm text-brand-cta-foreground/85 transition-colors hover:text-brand-cta-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cta-foreground/70 dark:text-muted-foreground dark:hover:text-brand-ink dark:focus-visible:ring-ring"
            >
              Solicitar cotización
            </RouterLink>
          </li>
          <li>
            <RouterLink
              to="/about"
              class="inline-block rounded-sm text-brand-cta-foreground/85 transition-colors hover:text-brand-cta-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cta-foreground/70 dark:text-muted-foreground dark:hover:text-brand-ink dark:focus-visible:ring-ring"
            >
              Sobre Ania
            </RouterLink>
          </li>
        </ul>
      </nav>

      <div class="space-y-2">
        <h3 class="text-base font-semibold text-brand-cta-foreground dark:text-brand-ink">
          Cómo trabajamos
        </h3>
        <p class="max-w-[34ch] text-pretty text-sm leading-6 text-brand-cta-foreground/85 dark:text-muted-foreground">
          Cada encargo personalizado se revisa y cotiza antes de confirmar precio, disponibilidad y
          coordinación de entrega local.
        </p>
      </div>
    </div>

    <div
      class="mx-auto mt-10 max-w-7xl border-t border-brand-cta-foreground/20 pt-6 text-xs text-brand-cta-foreground/75 dark:border-border dark:text-muted-foreground"
    >
      <p>© {{ currentYear }} Ania Hecho a Mano. Todos los derechos reservados.</p>
    </div>
  </footer>
</template>
