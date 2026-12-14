<script setup lang="ts">
import { ref } from "vue";
import {
  PopoverArrow,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
  TooltipArrow,
  TooltipContent,
  TooltipPortal,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from "radix-vue";

const props = withDefaults(
  defineProps<{
    text: string;
    heading?: string;
    side?: "top" | "right" | "bottom" | "left";
    /**
     * Cuando es true (por defecto, ideal para badges informativos), abre con
     * hover en mouse y con toque (tap) en móvil/táctil. Cuando es false (para
     * botones con acción propia como chips de filtro), usa solo tooltip de
     * hover/foco sin interferir con el clic.
     */
    tapToOpen?: boolean;
  }>(),
  {
    heading: "",
    side: "top",
    tapToOpen: true,
  },
);

const open = ref(false);
let closeTimer: ReturnType<typeof setTimeout> | null = null;

const clearCloseTimer = () => {
  if (closeTimer) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
};

const handlePointerEnter = (event: PointerEvent) => {
  if (!props.tapToOpen || event.pointerType !== "mouse") return;
  clearCloseTimer();
  open.value = true;
};

const handlePointerLeave = (event: PointerEvent) => {
  if (!props.tapToOpen || event.pointerType !== "mouse") return;
  clearCloseTimer();
  closeTimer = setTimeout(() => {
    open.value = false;
  }, 120);
};
</script>

<template>
  <PopoverRoot v-if="tapToOpen" v-model:open="open">
    <PopoverTrigger
      as-child
      @pointerenter="handlePointerEnter"
      @pointerleave="handlePointerLeave"
    >
      <slot />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        :side="side"
        :side-offset="8"
        :collision-padding="16"
        class="z-50 max-w-[min(20rem,calc(100vw-2rem))] rounded-lg border border-brand-border bg-popover px-3.5 py-2.5 text-sm leading-relaxed text-popover-foreground shadow-lg outline-none"
        @pointerenter="handlePointerEnter"
        @pointerleave="handlePointerLeave"
      >
        <p v-if="heading" class="mb-1 text-xs font-semibold tracking-wide text-brand-ink">
          {{ heading }}
        </p>
        <p class="text-sm leading-snug text-popover-foreground">
          {{ text }}
        </p>
        <PopoverArrow class="fill-popover" :width="12" :height="6" />
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>

  <TooltipProvider v-else :delay-duration="180">
    <TooltipRoot>
      <TooltipTrigger as-child>
        <slot />
      </TooltipTrigger>
      <TooltipPortal>
        <TooltipContent
          :side="side"
          :side-offset="8"
          :collision-padding="16"
          class="z-50 max-w-[min(20rem,calc(100vw-2rem))] rounded-lg border border-brand-border bg-popover px-3.5 py-2.5 text-sm leading-relaxed text-popover-foreground shadow-lg"
        >
          <p v-if="heading" class="mb-1 text-xs font-semibold tracking-wide text-brand-ink">
            {{ heading }}
          </p>
          <p class="text-sm leading-snug text-popover-foreground">
            {{ text }}
          </p>
          <TooltipArrow class="fill-popover" :width="12" :height="6" />
        </TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
</template>
