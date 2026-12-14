<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import { useRoute } from "vue-router";
import { ChevronDown } from "lucide-vue-next";
import DarkModeToggle from "@/components/DarkModeToggle.vue";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/authStore";

interface NavItem {
  readonly name: string;
  readonly href: string;
}

interface NavGroup {
  readonly id: "catalogo" | "pedidos";
  readonly label: string;
  readonly items: readonly NavItem[];
}

const route = useRoute();
const authStore = useAuthStore();
const navDesktopRef = useTemplateRef<HTMLElement>("navDesktop");
const grupoAbierto = shallowRef<NavGroup["id"] | null>(null);

const displayName = computed(() =>
  String(
    authStore.profile?.name ?? authStore.profile?.preferred_username ?? "Cuenta administradora",
  ),
);
const email = computed(() =>
  typeof authStore.profile?.email === "string" ? authStore.profile.email : "",
);

// Las rutas `/admin/products/:id/orders...` pertenecen operativamente a Pedidos,
// no al catálogo de Productos.
const esRutaPedidoDeProducto = computed(() =>
  /^\/admin\/products\/[^/]+\/orders(?:\/|$)/.test(route.path),
);

const esRutaActiva = (href: string) => {
  if (href === "/admin/products" && esRutaPedidoDeProducto.value) {
    return false;
  }
  if (href === "/admin/orders" && esRutaPedidoDeProducto.value) {
    return true;
  }
  return route.path === href || (href !== "/" && route.path.startsWith(`${href}/`));
};

const navGroups: readonly NavGroup[] = [
  {
    id: "catalogo",
    label: "Catálogo",
    items: [
      { name: "Productos", href: "/admin/products" },
      { name: "Componentes", href: "/admin/components" },
      { name: "Catalogador IA", href: "/admin/catalogador" },
    ],
  },
  {
    id: "pedidos",
    label: "Pedidos",
    items: [
      { name: "Solicitudes", href: "/admin/solicitudes" },
      { name: "Historial de Pedidos", href: "/admin/orders" },
      { name: "Conversaciones", href: "/admin/conversaciones" },
    ],
  },
];

const agendaItem: NavItem = { name: "Agenda", href: "/admin/agenda" };

const mobileMenuItems: readonly NavItem[] = [
  { name: "Inicio", href: "/" },
  ...navGroups.flatMap((group) => group.items),
  agendaItem,
  { name: "Perfil", href: "/settings/profile" },
];

function esGrupoActivo(group: NavGroup): boolean {
  return group.items.some((item) => esRutaActiva(item.href));
}

function toggleGrupo(id: NavGroup["id"]): void {
  grupoAbierto.value = grupoAbierto.value === id ? null : id;
}

function cerrarMenus(): void {
  grupoAbierto.value = null;
}

function onClickDocumento(evento: MouseEvent): void {
  if (!grupoAbierto.value) {
    return;
  }
  const target = evento.target as Node | null;
  if (target && navDesktopRef.value && !navDesktopRef.value.contains(target)) {
    cerrarMenus();
  }
}

function onKeydownDocumento(evento: KeyboardEvent): void {
  if (evento.key === "Escape" && grupoAbierto.value) {
    cerrarMenus();
  }
}

watch(
  () => route.path,
  () => {
    cerrarMenus();
  },
);

onMounted(() => {
  document.addEventListener("click", onClickDocumento);
  document.addEventListener("keydown", onKeydownDocumento);
});

onBeforeUnmount(() => {
  document.removeEventListener("click", onClickDocumento);
  document.removeEventListener("keydown", onKeydownDocumento);
});
</script>

<template>
  <header class="sticky top-0 z-50 w-full border-b border-border bg-card shadow-xs">
    <div class="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
      <nav ref="navDesktop" class="hidden items-center gap-2 md:flex" aria-label="Administración">
        <router-link
          to="/"
          :aria-current="esRutaActiva('/') ? 'page' : undefined"
          class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :class="
            esRutaActiva('/')
              ? 'bg-brand-surface font-semibold text-brand-ink'
              : 'text-muted-foreground'
          "
        >
          Inicio
        </router-link>

        <div
          v-for="group in navGroups"
          :key="group.id"
          class="relative"
        >
          <button
            type="button"
            :aria-expanded="grupoAbierto === group.id"
            :aria-controls="`admin-nav-group-${group.id}`"
            aria-haspopup="true"
            class="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            :class="
              esGrupoActivo(group)
                ? 'bg-brand-surface font-semibold text-brand-ink'
                : 'text-muted-foreground'
            "
            @click="toggleGrupo(group.id)"
          >
            <span>{{ group.label }}</span>
            <ChevronDown
              class="h-3.5 w-3.5 transition-transform"
              :class="grupoAbierto === group.id ? 'rotate-180' : ''"
              aria-hidden="true"
            />
          </button>

          <div
            v-if="grupoAbierto === group.id"
            :id="`admin-nav-group-${group.id}`"
            class="absolute left-0 top-full z-50 mt-1.5 min-w-48 rounded-lg border border-border bg-card p-1 shadow-md"
          >
            <router-link
              v-for="item in group.items"
              :key="item.href"
              :to="item.href"
              :aria-current="esRutaActiva(item.href) ? 'page' : undefined"
              class="block rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-muted/70 hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              :class="
                esRutaActiva(item.href)
                  ? 'bg-brand-surface font-semibold text-brand-ink'
                  : 'text-foreground'
              "
              @click="cerrarMenus"
            >
              {{ item.name }}
            </router-link>
          </div>
        </div>

        <router-link
          :to="agendaItem.href"
          :aria-current="esRutaActiva(agendaItem.href) ? 'page' : undefined"
          class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :class="
            esRutaActiva(agendaItem.href)
              ? 'bg-brand-surface font-semibold text-brand-ink'
              : 'text-muted-foreground'
          "
        >
          {{ agendaItem.name }}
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
