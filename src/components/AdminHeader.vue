<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import DarkModeToggle from "@/components/DarkModeToggle.vue";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/authStore";

const route = useRoute();
const authStore = useAuthStore();
const displayName = computed(() =>
  String(
    authStore.profile?.name ?? authStore.profile?.preferred_username ?? "Cuenta administradora",
  ),
);
const email = computed(() =>
  typeof authStore.profile?.email === "string" ? authStore.profile.email : "",
);
const esRutaActiva = (href: string) =>
  route.path === href || (href !== "/" && route.path.startsWith(`${href}/`));

const menuItems = [
  { name: "Inicio", href: "/" },
  { name: "Productos", href: "/admin/products" },
  { name: "Componentes", href: "/admin/components" },
  { name: "Solicitudes", href: "/admin/solicitudes" },
  { name: "Historial de Pedidos", href: "/admin/orders" },
  { name: "Agenda", href: "/admin/agenda" },
  { name: "Conversaciones", href: "/admin/conversaciones" },
  { name: "Catalogador IA", href: "/admin/catalogador" },
];

const mobileMenuItems = [...menuItems, { name: "Perfil", href: "/settings/profile" }];
</script>

<template>
  <header class="sticky top-0 z-50 w-full border-b border-border bg-card shadow-xs">
    <div class="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
      <nav class="hidden items-center gap-5 md:flex" aria-label="Administración">
        <router-link
          v-for="item in menuItems"
          :key="item.href"
          :to="item.href"
          :aria-current="esRutaActiva(item.href) ? 'page' : undefined"
          class="rounded-md px-2 py-1 text-sm font-medium transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :class="
            esRutaActiva(item.href)
              ? 'bg-brand-surface font-semibold text-brand-ink'
              : 'text-muted-foreground'
          "
        >
          {{ item.name }}
        </router-link>
      </nav>
      <div class="flex min-w-0 items-center gap-3">
        <router-link
          to="/settings/profile"
          aria-label="Ver perfil"
          :aria-current="esRutaActiva('/settings/profile') ? 'page' : undefined"
          class="hidden min-w-0 rounded-md px-2 py-1 text-right transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:block"
          :class="esRutaActiva('/settings/profile') ? 'bg-brand-surface' : ''"
        >
          <span class="block truncate text-sm font-medium text-foreground">
            {{ displayName }}
          </span>
          <span v-if="email" class="block truncate text-xs text-muted-foreground">
            {{ email }}
          </span>
        </router-link>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Cerrar sesión"
          :disabled="authStore.loading"
          @click="authStore.signout"
        >
          {{ authStore.loading ? "Saliendo…" : "Salir" }}
        </Button>
        <DarkModeToggle />
      </div>
    </div>
    <p
      v-if="authStore.error"
      role="alert"
      class="mx-auto max-w-7xl px-4 pb-2 text-sm text-destructive sm:px-6"
    >
      {{ authStore.error }}
    </p>
    <nav
      class="flex gap-2 overflow-x-auto border-t border-border bg-muted/40 px-4 py-2.5 md:hidden"
      aria-label="Administración móvil"
    >
      <router-link
        v-for="item in mobileMenuItems"
        :key="item.href"
        :to="item.href"
        :aria-current="esRutaActiva(item.href) ? 'page' : undefined"
        class="whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        :class="
          esRutaActiva(item.href)
            ? 'bg-brand-surface font-semibold text-brand-ink'
            : 'text-muted-foreground hover:text-brand-ink'
        "
      >
        {{ item.name }}
      </router-link>
    </nav>
  </header>
</template>
