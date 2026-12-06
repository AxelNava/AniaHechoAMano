<script setup lang="ts">
import { ref, computed, watch, nextTick, onUnmounted } from "vue";
import { RouterLink, useRoute } from "vue-router";
import BrandLogo from "@/components/BrandLogo.vue";
import DarkModeToggle from "@/components/DarkModeToggle.vue";
import { ADMIN_ROLES, useAuthStore } from "@/stores/authStore";

const route = useRoute();
const mobileMenuOpen = ref(false);
const accountMenuOpen = ref(false);
const isSigningOut = ref(false);
const signoutError = ref<string | null>(null);
const menuTriggerRef = ref<HTMLButtonElement | null>(null);
const accountTriggerRef = ref<HTMLButtonElement | null>(null);
const accountMenuWrapperRef = ref<HTMLDivElement | null>(null);
const accountMenuRef = ref<HTMLDivElement | null>(null);
const authStore = useAuthStore();

const leftCategories = [
  { name: "Sublimación", href: "/categoria/sublimacion" },
  { name: "Adornos de fiesta", href: "/categoria/adornos-de-fiesta" },
];

const rightCategories = [
  { name: "Papelería creativa", href: "/categoria/papeleria-creativa" },
  { name: "Postres", href: "/categoria/postres" },
];

const mobileCatalogLinks = [
  { name: "Inicio", href: "/" },
  ...leftCategories,
  ...rightCategories,
];

const isAuthReady = computed(() => authStore.initialized !== false);
const isAuthenticated = computed(() => authStore.authenticated);
const showAccountControls = computed(
  () => isAuthenticated.value || isSigningOut.value,
);
const isAdmin = computed(
  () => isAuthenticated.value && authStore.hasAnyRole(ADMIN_ROLES),
);

const accountLabel = computed(() => {
  const profile = authStore.profile;
  if (!profile) return null;

  const candidate =
    profile.given_name ??
    profile.name ??
    profile.preferred_username ??
    profile.email;

  return typeof candidate === "string" && candidate.trim().length > 0
    ? candidate.trim()
    : null;
});

const isRouteActive = (href: string) => {
  if (href === "/") {
    return route.path === "/";
  }
  return route.path === href || route.path.startsWith(`${href}/`);
};

const closeMobileMenu = async (options?: { restoreFocus?: boolean }) => {
  if (!mobileMenuOpen.value) return;
  mobileMenuOpen.value = false;
  if (options?.restoreFocus) {
    await nextTick();
    menuTriggerRef.value?.focus();
  }
};

const toggleMobileMenu = () => {
  mobileMenuOpen.value = !mobileMenuOpen.value;
};

const getAccountMenuItems = (): HTMLElement[] => {
  if (!accountMenuRef.value) return [];
  return Array.from(
    accountMenuRef.value.querySelectorAll<HTMLElement>('[role="menuitem"]'),
  ).filter((item) => !item.hasAttribute("disabled"));
};

const closeAccountMenu = async (options?: { restoreFocus?: boolean }) => {
  if (!accountMenuOpen.value) return;
  accountMenuOpen.value = false;
  if (options?.restoreFocus) {
    await nextTick();
    accountTriggerRef.value?.focus();
  }
};

const openAccountMenu = async (options?: { focusFirst?: boolean }) => {
  accountMenuOpen.value = true;
  if (options?.focusFirst) {
    await nextTick();
    getAccountMenuItems()[0]?.focus();
  }
};

const toggleAccountMenu = () => {
  if (accountMenuOpen.value) {
    void closeAccountMenu();
  } else {
    void openAccountMenu();
  }
};

const handleAccountTriggerKeydown = (event: KeyboardEvent) => {
  if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      void openAccountMenu({ focusFirst: true });
    }
  }
};

const handleAccountMenuKeydown = (event: KeyboardEvent) => {
  if (event.key === "Escape") {
    event.preventDefault();
    void closeAccountMenu({ restoreFocus: true });
    return;
  }

  if (event.key === "Tab") {
    void closeAccountMenu();
    return;
  }

  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;

  const items = getAccountMenuItems();
  if (items.length === 0) return;

  event.preventDefault();
  const currentIndex = items.indexOf(document.activeElement as HTMLElement);

  let nextIndex = 0;
  if (event.key === "Home") {
    nextIndex = 0;
  } else if (event.key === "End") {
    nextIndex = items.length - 1;
  } else if (event.key === "ArrowDown") {
    nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
  } else if (event.key === "ArrowUp") {
    nextIndex =
      currentIndex <= 0 ? items.length - 1 : (currentIndex - 1) % items.length;
  }

  items[nextIndex]?.focus();
};

const handleAccountFocusOut = (event: FocusEvent) => {
  const nextTarget = event.relatedTarget as Node | null;
  if (
    nextTarget &&
    accountMenuWrapperRef.value &&
    !accountMenuWrapperRef.value.contains(nextTarget)
  ) {
    void closeAccountMenu();
  }
};

const handleGlobalKeydown = (event: KeyboardEvent) => {
  if (event.key !== "Escape") return;
  if (accountMenuOpen.value) {
    void closeAccountMenu({ restoreFocus: true });
  }
  if (mobileMenuOpen.value) {
    void closeMobileMenu({ restoreFocus: true });
  }
};

const handleGlobalPointerDown = (event: PointerEvent) => {
  if (
    accountMenuOpen.value &&
    accountMenuWrapperRef.value &&
    !accountMenuWrapperRef.value.contains(event.target as Node)
  ) {
    void closeAccountMenu();
  }
};

const handleLogout = async () => {
  if (isSigningOut.value) return;
  isSigningOut.value = true;
  signoutError.value = null;
  try {
    await authStore.signout();
    if (authStore.error) {
      signoutError.value = authStore.error;
    } else {
      void closeAccountMenu();
      void closeMobileMenu();
    }
  } catch {
    signoutError.value =
      authStore.error ?? "No se pudo cerrar sesión. Inténtalo de nuevo.";
  } finally {
    isSigningOut.value = false;
  }
};

const dismissSignoutError = () => {
  signoutError.value = null;
};

watch([mobileMenuOpen, accountMenuOpen], ([mobileOpen, accountOpen]) => {
  if (typeof window === "undefined") return;
  if (mobileOpen || accountOpen) {
    window.addEventListener("keydown", handleGlobalKeydown);
  } else {
    window.removeEventListener("keydown", handleGlobalKeydown);
  }
  if (accountOpen) {
    window.addEventListener("pointerdown", handleGlobalPointerDown);
  } else {
    window.removeEventListener("pointerdown", handleGlobalPointerDown);
  }
});

watch(
  () => route.path,
  () => {
    void closeMobileMenu();
    void closeAccountMenu();
  },
);

onUnmounted(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("keydown", handleGlobalKeydown);
    window.removeEventListener("pointerdown", handleGlobalPointerDown);
  }
});
</script>

<template>
  <header class="sticky top-0 z-50 bg-background border-b border-border">
    <a
      href="#main-content"
      class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-full focus:bg-brand-cta focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-cta-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
    >
      Saltar al contenido principal
    </a>

    <nav aria-label="Navegación principal">
      <!-- Desktop Layout: 2+2 categorías con logo centrado, CTA de pedido y menú de cuenta compacto -->
      <div
        class="hidden lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 xl:gap-6 px-4 xl:px-8 h-20 max-w-7xl mx-auto"
      >
        <div class="flex items-center justify-end gap-1 xl:gap-2 min-w-0">
          <RouterLink
            v-for="category in leftCategories"
            :key="category.href"
            :to="category.href"
            :aria-current="isRouteActive(category.href) ? 'page' : undefined"
            class="px-3 xl:px-3.5 py-2 rounded-full text-sm xl:text-base transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            :class="
              isRouteActive(category.href)
                ? 'bg-brand-surface text-brand-ink font-semibold'
                : 'text-brand-ink font-medium hover:bg-brand-surface/50'
            "
          >
            {{ category.name }}
          </RouterLink>
        </div>

        <div class="flex justify-center px-2 xl:px-4 shrink-0">
          <RouterLink
            to="/"
            aria-label="Ania Hecho a Mano — Inicio"
            :aria-current="isRouteActive('/') ? 'page' : undefined"
            class="inline-flex items-center rounded-full px-3 py-1 text-brand-ink hover:bg-brand-surface/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <BrandLogo
              class="h-11 xl:h-12 w-auto"
              :style="
                route.path !== '/' ? 'view-transition-name: main-logo' : ''
              "
            />
          </RouterLink>
        </div>

        <div class="flex items-center justify-between gap-2 xl:gap-4 min-w-0">
          <div class="flex items-center gap-1 xl:gap-2 min-w-0">
            <RouterLink
              v-for="category in rightCategories"
              :key="category.href"
              :to="category.href"
              :aria-current="isRouteActive(category.href) ? 'page' : undefined"
              class="px-3 xl:px-3.5 py-2 rounded-full text-sm xl:text-base transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              :class="
                isRouteActive(category.href)
                  ? 'bg-brand-surface text-brand-ink font-semibold'
                  : 'text-brand-ink font-medium hover:bg-brand-surface/50'
              "
            >
              {{ category.name }}
            </RouterLink>
          </div>

          <div
            class="flex items-center gap-1.5 xl:gap-2 pl-2.5 xl:pl-4 border-l border-border shrink-0"
          >
            <RouterLink
              to="/pedido"
              :aria-current="isRouteActive('/pedido') ? 'page' : undefined"
              class="px-3 xl:px-3.5 py-2 rounded-full text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              :class="
                isRouteActive('/pedido')
                  ? 'bg-brand-surface text-brand-ink ring-1 ring-brand-border'
                  : 'bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta/90'
              "
            >
              Cotizar
            </RouterLink>

            <span
              v-if="!isAuthReady"
              data-testid="auth-loading-placeholder"
              aria-busy="true"
              aria-label="Cargando sesión"
              class="inline-block h-10 w-10 rounded-full bg-brand-surface/40 animate-pulse"
            />

            <RouterLink
              v-else-if="!showAccountControls"
              to="/login"
              aria-label="Iniciar sesión"
              title="Iniciar sesión"
              :aria-current="isRouteActive('/login') ? 'page' : undefined"
              class="inline-flex items-center justify-center gap-1.5 h-10 px-2.5 xl:px-3 rounded-full text-sm transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              :class="
                isRouteActive('/login')
                  ? 'bg-brand-surface text-brand-ink font-semibold'
                  : 'text-brand-ink font-medium hover:bg-brand-surface/50'
              "
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                class="shrink-0"
              >
                <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <span class="sr-only xl:not-sr-only">Iniciar sesión</span>
            </RouterLink>

            <div
              v-else
              ref="accountMenuWrapperRef"
              class="relative"
              @focusout="handleAccountFocusOut"
            >
              <button
                id="desktop-account-trigger"
                ref="accountTriggerRef"
                type="button"
                aria-haspopup="menu"
                aria-controls="desktop-account-menu"
                :aria-expanded="accountMenuOpen"
                :aria-label="
                  isSigningOut
                    ? 'Cerrando sesión'
                    : accountLabel
                      ? `Menú de cuenta de ${accountLabel}`
                      : 'Menú de cuenta'
                "
                :disabled="isSigningOut"
                class="inline-flex items-center justify-center gap-1.5 h-10 px-2.5 xl:px-3 rounded-full text-sm font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                :class="
                  accountMenuOpen || isRouteActive('/admin')
                    ? 'bg-brand-surface text-brand-ink font-semibold'
                    : 'text-brand-ink hover:bg-brand-surface/50'
                "
                @click="toggleAccountMenu"
                @keydown="handleAccountTriggerKeydown"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                  class="shrink-0"
                >
                  <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span class="hidden xl:inline max-w-20 truncate">
                  {{ isSigningOut ? "Saliendo…" : (accountLabel ?? "Cuenta") }}
                </span>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                  class="shrink-0 transition-transform"
                  :class="accountMenuOpen ? 'rotate-180' : ''"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              <div
                v-if="accountMenuOpen"
                id="desktop-account-menu"
                ref="accountMenuRef"
                role="menu"
                aria-labelledby="desktop-account-trigger"
                class="absolute right-0 top-full mt-2 min-w-52 rounded-xl border border-border bg-background p-1.5 shadow-md z-50"
                @keydown="handleAccountMenuKeydown"
              >
                <p
                  v-if="accountLabel"
                  class="px-3 py-1.5 text-xs font-medium text-muted-foreground truncate"
                  :title="accountLabel"
                >
                  {{ accountLabel }}
                </p>

                <RouterLink
                  v-if="isAdmin"
                  to="/admin/products"
                  role="menuitem"
                  :aria-current="isRouteActive('/admin') ? 'page' : undefined"
                  class="flex items-center w-full px-3 py-2 rounded-lg text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  :class="
                    isRouteActive('/admin')
                      ? 'bg-brand-surface text-brand-ink font-semibold'
                      : 'text-brand-ink font-medium hover:bg-brand-surface/50'
                  "
                  @click="closeAccountMenu()"
                >
                  Admin
                </RouterLink>

                <hr
                  v-if="accountLabel || isAdmin"
                  class="my-1 border-border"
                />

                <button
                  type="button"
                  role="menuitem"
                  :disabled="isSigningOut"
                  class="flex items-center w-full px-3 py-2 rounded-lg text-sm font-medium text-brand-ink hover:bg-brand-surface/50 transition-colors text-left cursor-pointer disabled:opacity-50 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  @click="handleLogout"
                >
                  {{ isSigningOut ? "Saliendo…" : "Cerrar sesión" }}
                </button>
              </div>
            </div>

            <DarkModeToggle />
          </div>
        </div>
      </div>

      <!-- Mobile Layout -->
      <div class="lg:hidden">
        <div
          class="relative z-50 flex items-center justify-between px-4 h-16 bg-background"
        >
          <RouterLink
            to="/"
            aria-label="Ania Hecho a Mano — Inicio"
            :aria-current="isRouteActive('/') ? 'page' : undefined"
            class="inline-flex items-center rounded-full px-1 py-0.5 text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            @click="closeMobileMenu()"
          >
            <BrandLogo class="h-11 w-auto" />
          </RouterLink>

          <button
            ref="menuTriggerRef"
            type="button"
            aria-controls="mobile-nav-menu"
            :aria-expanded="mobileMenuOpen"
            :aria-label="
              mobileMenuOpen
                ? 'Cerrar menú de navegación'
                : 'Abrir menú de navegación'
            "
            class="inline-flex items-center justify-center h-11 w-11 rounded-full text-brand-ink hover:bg-brand-surface/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            @click="toggleMobileMenu"
          >
            <svg
              v-if="mobileMenuOpen"
              xmlns="http://www.w3.org/2000/svg"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
            <svg
              v-else
              xmlns="http://www.w3.org/2000/svg"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <line x1="4" x2="20" y1="6" y2="6" />
              <line x1="4" x2="20" y1="12" y2="12" />
              <line x1="4" x2="20" y1="18" y2="18" />
            </svg>
          </button>
        </div>

        <div
          v-if="mobileMenuOpen"
          data-testid="mobile-nav-backdrop"
          class="fixed inset-0 top-16 z-40 bg-foreground/20"
          aria-hidden="true"
          @click="closeMobileMenu()"
        />

        <div
          v-if="mobileMenuOpen"
          id="mobile-nav-menu"
          class="fixed inset-x-0 top-16 z-50 max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-border bg-background px-4 py-4 space-y-4 shadow-md"
        >
          <div class="space-y-1">
            <RouterLink
              v-for="item in mobileCatalogLinks"
              :key="item.href"
              :to="item.href"
              :aria-current="isRouteActive(item.href) ? 'page' : undefined"
              class="flex items-center min-h-11 px-4 rounded-full text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              :class="
                isRouteActive(item.href)
                  ? 'bg-brand-surface text-brand-ink font-semibold'
                  : 'text-brand-ink font-medium hover:bg-brand-surface/50'
              "
              @click="closeMobileMenu()"
            >
              {{ item.name }}
            </RouterLink>
          </div>

          <div class="pt-3 border-t border-border flex flex-col gap-2">
            <RouterLink
              to="/pedido"
              :aria-current="isRouteActive('/pedido') ? 'page' : undefined"
              class="flex items-center justify-center min-h-11 px-4 rounded-full text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              :class="
                isRouteActive('/pedido')
                  ? 'bg-brand-surface text-brand-ink ring-1 ring-brand-border'
                  : 'bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta/90'
              "
              @click="closeMobileMenu()"
            >
              Hacer un pedido
            </RouterLink>

            <p
              v-if="isAuthenticated && accountLabel"
              class="px-4 text-xs font-medium text-muted-foreground truncate"
            >
              Sesión iniciada como {{ accountLabel }}
            </p>

            <RouterLink
              v-if="isAdmin"
              to="/admin/products"
              :aria-current="isRouteActive('/admin') ? 'page' : undefined"
              class="flex items-center justify-center min-h-11 px-4 rounded-full text-sm transition-colors border border-brand-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              :class="
                isRouteActive('/admin')
                  ? 'bg-brand-surface text-brand-ink font-semibold'
                  : 'text-brand-ink font-medium hover:bg-brand-surface/50'
              "
              @click="closeMobileMenu()"
            >
              Admin
            </RouterLink>

            <span
              v-if="!isAuthReady"
              aria-busy="true"
              class="flex items-center justify-center min-h-11 px-4 rounded-full text-sm text-muted-foreground"
            >
              Cargando sesión…
            </span>

            <RouterLink
              v-else-if="!showAccountControls"
              to="/login"
              :aria-current="isRouteActive('/login') ? 'page' : undefined"
              class="flex items-center justify-center min-h-11 px-4 rounded-full text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              :class="
                isRouteActive('/login')
                  ? 'bg-brand-surface text-brand-ink font-semibold'
                  : 'text-brand-ink font-medium hover:bg-brand-surface/50'
              "
              @click="closeMobileMenu()"
            >
              Iniciar sesión
            </RouterLink>

            <button
              v-else
              type="button"
              :disabled="isSigningOut"
              class="flex items-center justify-center min-h-11 px-4 rounded-full text-sm font-medium text-brand-ink hover:bg-brand-surface/50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              @click="handleLogout"
            >
              {{ isSigningOut ? "Saliendo…" : "Cerrar sesión" }}
            </button>
          </div>

          <div class="pt-3 border-t border-border">
            <DarkModeToggle show-label />
          </div>
        </div>
      </div>
    </nav>

    <div
      v-if="signoutError"
      role="alert"
      class="border-t border-destructive/30 bg-destructive/10 px-4 py-2 text-sm text-destructive"
    >
      <div class="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <span>{{ signoutError }}</span>
        <button
          type="button"
          class="rounded-full px-2.5 py-1 text-xs font-medium hover:bg-destructive/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          @click="dismissSignoutError"
        >
          Cerrar
        </button>
      </div>
    </div>
  </header>
</template>
