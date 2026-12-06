# CLAUDE.md — AniaHechoAMano (frontend)

Las instrucciones canónicas del repositorio viven en `AGENTS.md`. Léelo y respétalo en su totalidad.

Resumen rápido:
- **Gestor de paquetes:** siempre `bun` (NUNCA `npm`, `yarn` ni `pnpm`; único lockfile válido: `bun.lock`).
- **Idioma:** español neutro/profesional en UI y documentación.
- **Vue:** sigue `.agents/skills/vue-best-practices/` (`<script setup lang="ts">`, Composition API).
- **Producto y diseño:** respeta `PRODUCT.md` y `DESIGN.md`.
- **Verificación:** `bun run type-check`, `bun lint` y tests focalizados con `bunx vitest run <spec>`.
