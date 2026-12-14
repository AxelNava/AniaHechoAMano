<script setup lang="ts">
import { AlertCircle, RefreshCw } from "lucide-vue-next";
import { Button } from "@/components/ui/button";

withDefaults(
  defineProps<{
    title?: string;
    message?: string;
    retrying?: boolean;
    headingTag?: "h1" | "h2";
  }>(),
  {
    title: "No pudimos cargar el historial",
    message: "",
    retrying: false,
    headingTag: "h2",
  },
);

const emit = defineEmits<{
  retry: [];
}>();
</script>

<template>
  <div
    class="rounded-lg border border-border bg-card px-6 py-12 text-center shadow-sm"
    role="alert"
  >
    <div
      class="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10"
    >
      <AlertCircle class="h-7 w-7 text-destructive" aria-hidden="true" />
    </div>
    <component :is="headingTag" class="text-lg font-semibold text-foreground">{{ title }}</component>
    <p class="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
      {{
        message || "Ocurrió un error al obtener los pedidos. Revisa tu conexión e inténtalo de nuevo."
      }}
    </p>
    <Button
      type="button"
      :disabled="retrying"
      class="mt-5 bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta-hover"
      @click="emit('retry')"
    >
      <RefreshCw
        class="h-4 w-4 motion-reduce:animate-none"
        :class="{ 'animate-spin': retrying }"
        aria-hidden="true"
      />
      {{ retrying ? "Reintentando..." : "Reintentar" }}
    </Button>
  </div>
</template>
