# AGENTS.md — AniaHechoAMano (frontend)

SPA del negocio artesanal **Ania Hecho a Mano**: catálogo público por categorías (**Adornos de fiesta**, **Papelería creativa**, **Postres**, **Sublimación**), flujo de pedidos y cotizaciones (`/pedido`), chatbot público con historial por pedido y panel de administración de productos, pedidos, componentes y agenda. Todo el código de UI y copy público está en **español neutro/profesional**.

> Repo **independiente** del backend (`../AniaHechoAManoBackend`). Se comunica con él por API REST bajo `/api`.
> Fuentes de verdad de producto y diseño: `PRODUCT.md` y `DESIGN.md`.

## Reglas obligatorias

1. **Gestor de paquetes: `bun` (NUNCA `npm`, `yarn` ni `pnpm`).**
   - Usa siempre `bun` para instalar, ejecutar scripts o correr binarios locales: `bun install`, `bun dev`, `bun add <paquete>`, `bunx <bin>`.
   - El único lockfile válido del repo es `bun.lock`. Nunca generes ni commitees `pnpm-lock.yaml`, `pnpm-workspace.yaml` ni `package-lock.json`.
2. **Extracción de componentes:** extrae un componente nuevo **solo cuando una sección de estilos/estructura se repite más de 3 veces**, y **pregunta antes** de realizar esa refactorización (regla heredada de `.junie/agents.md`).
3. **Skill obligatoria de Vue:** para cualquier tarea en Vue (`.vue`, Vue Router, Pinia, Vite con Vue), carga y sigue `.agents/skills/vue-best-practices/` (Composition API + `<script setup lang="ts">`, props↓ / events↑, composables).
4. **Privacidad de datos de pedidos:** no persistas PII de pedidos (teléfonos, direcciones, fotos de referencia) en `localStorage`; usa el borrador seguro en `sessionStorage` (`src/stores/pedidoClienteStore.ts`).

## Stack actual

- **Vue 3.5** (Composition API, `<script setup lang="ts">`) — SPA, sin SSR
- **TypeScript 6** strict · alias `@/*` → `src/*`
- **Vite 8** · **Tailwind CSS 4** (`@tailwindcss/vite`, tokens semánticos en `src/assets/main.css`)
- **shadcn-vue** sobre **radix-vue** en `src/components/ui/`
- **Pinia 3** · **Vue Router 5** (`createWebHistory`, lazy-loading, guards de rol, view transitions)
- **Auth OIDC:** `oidc-client-ts` contra IdentityServer (`src/auth/authService.ts`, `src/stores/authStore.ts`, circuit breaker `src/auth/authLoopGuard.ts`)
- **Tests:** **Vitest 4** (unit, jsdom) + **Playwright** (E2E real-only, `headless: false`, `workers: 1`, `e2e/`)
- **Lint y formato:** **oxlint** + **ESLint 10** + **Prettier**

## Comandos (`bun`)

```bash
bun install
bun dev                          # vite dev server (:5173)
bun run build                    # type-check + vite build
bun run type-check               # vue-tsc --noEmit
bun run test:unit                # vitest
bunx vitest run <spec>           # test unitario focalizado
bun run test:e2e                 # playwright test (real-only, contra backend + IdentityServer vivos)
bun run backend:inspect          # inspecciona contratos REST del backend hermano (Tree-sitter)
bun run backend:inspect:check    # valida contratos del backend sin modificar archivos
bun run test:backend-contract    # tests del inspector de contratos
bun lint                         # oxlint + eslint (--fix)
bun run format                   # prettier --write src/
```

## Estructura clave (`src/`)

- `pages/` y `views/` — pantallas por ruta (catálogo público, detalle, wizard `/pedido`, chatbot, auth OIDC, panel `/admin/*`).
- `components/` — `ui/` (shadcn-vue), `base/`, `chat/` (`ChatPanel.vue` con historial por pedido), `dashboard/` (catálogos admin, tablas, gestores de imágenes/componentes), `LandingNavbar.vue`, `AdminHeader.vue`.
- `layouts/` — `AppLayout`, `AdminDashboardLayout`, `AuthLayout`, `ProductLayout`, `SettingsLayout`.
- `stores/` — Pinia: `authStore` (sesión OIDC, roles `ADMIN_ROLES` y `BUYER_ROLE`), `pedidoClienteStore` (borrador seguro en `sessionStorage`), `appStore`, `categoriesStore`, `componentsStore`.
- `services/` — cliente HTTP centralizado `services/http/apiClient.ts` (Fetch nativo + manejo de `auth` y 401), más servicios por dominio (`products/`, `orders/`, `categories/`, `clientes/`, `history/`, `botService.ts`). `composables/useFetch.ts` delega en `apiClient.ts`.
- `config/catalog.ts` — mapea slugs públicos (`/categoria/:slug`) a los nombres de categoría del backend.
- `types/` — DTOs por dominio; mantenidos junto al inspector `tools/backend-contract/`.

## Deuda técnica y trampas vigentes

- **Solapamiento `pages/` vs `views/`:** ambas carpetas contienen pantallas; al crear una vista nueva, sigue el patrón de la feature vecina sin duplicar.
- **`AdminDashboardLayout` duplicado:** existe en `src/layouts/` y `src/pages/admin/`; verifica cuál referencia `src/router/index.ts` antes de editar.
- **Carpeta `backup/`:** código legado en React/JSX (fuera de lint). No la toques ni la uses como referencia.
- **`src/stores/counter.ts`:** store demo del scaffold sin uso real.
- **Artefactos heredados:** `SKILL.md` en la raíz es una plantilla vacía y `.ai/mcp/mcp.json` está vacío.

## Verificación antes de cerrar un cambio

1. Ejecuta `bun run type-check` y `bun lint`.
2. Ejecuta los tests unitarios afectados con `bunx vitest run <spec>` (y E2E real con `bun run test:e2e` cuando toques flujos de auth, pedidos, imágenes binarias o chatbot).
3. Si cambiaste contratos con el backend, corre `bun run backend:inspect:check` y sincroniza los DTOs en `src/types/`.
