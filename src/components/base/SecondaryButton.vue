<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

const props = defineProps<{
  url?: string
  selected?: boolean
}>()

const isInternalRoute = computed(() => Boolean(props.url?.startsWith('/')))

const buttonClasses = computed(() => [
  'inline-flex items-center justify-center rounded-3xl border-2 px-6 py-3 text-center font-sans text-sm font-medium transition-[color,background-color,border-color,transform] duration-200 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/35',
  props.selected
    ? 'border-brand-cta bg-brand-cta text-brand-cta-foreground hover:border-brand-cta-hover hover:bg-brand-cta-hover'
    : 'border-brand-cta bg-card text-brand-ink hover:bg-brand-cta hover:text-brand-cta-foreground',
])
</script>

<template>
  <RouterLink v-if="isInternalRoute && url" :to="url" :class="buttonClasses">
    <slot />
  </RouterLink>
  <a v-else :href="url || '#'" :class="buttonClasses">
    <slot />
  </a>
</template>
