<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

const props = defineProps<{
  title: string
  tags: Record<string, string>
  className?: string
  classNameImg?: string
  urlTarget?: string
  imageSrc?: string
  ariaLabel?: string
}>()

const tagsArray = computed(() => Object.values(props.tags))
</script>

<template>
  <article
    class="group relative grid grid-rows-[auto_1fr] overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-brand-border hover:shadow-lg focus-within:ring-2 focus-within:ring-ring/50"
    :class="className"
  >
    <div class="relative aspect-video overflow-hidden bg-brand-surface">
      <img
        :src="imageSrc"
        alt=""
        class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        :class="classNameImg"
      />
    </div>
    <div class="flex flex-col px-6 py-5">
      <h3 class="font-inter-var text-xl font-semibold text-brand-ink">
        <RouterLink
          v-if="urlTarget"
          :to="urlTarget"
          :aria-label="ariaLabel"
          class="rounded-sm after:absolute after:inset-0 after:z-10 after:content-[''] group-hover:underline focus-visible:outline-none"
        >
          {{ title }}
        </RouterLink>
        <a
          v-else
          href="#"
          :aria-label="ariaLabel"
          class="rounded-sm after:absolute after:inset-0 after:z-10 after:content-[''] group-hover:underline focus-visible:outline-none"
        >
          {{ title }}
        </a>
      </h3>
      <p class="my-3 flex-1 font-inter-var text-sm leading-6 text-muted-foreground">
        <slot />
      </p>
      <div v-if="tagsArray.length > 0" class="flex flex-wrap gap-2">
        <span
          v-for="(tag, index) in tagsArray"
          :key="index"
          class="rounded-full bg-brand-surface px-3.5 py-1 font-inter-var text-xs font-semibold text-brand-ink"
        >
          {{ tag }}
        </span>
      </div>
      <span
        aria-hidden="true"
        class="mt-4 inline-flex items-center gap-1 font-sans text-sm font-medium text-brand-ink transition-transform duration-200 group-hover:translate-x-0.5"
      >
        Ver detalles →
      </span>
    </div>
  </article>
</template>
