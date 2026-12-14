<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  Loader2,
  PackagePlus,
  Plus,
  RefreshCw,
  Trash2,
  Undo2,
  X,
} from "lucide-vue-next";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { BorradorCatalogacionEditable } from "@/composables/catalogador/useCatalogadorChat";
import { TIPOS_IMAGEN_PERMITIDOS, useImagenAdjunta } from "@/composables/chat/useImagenAdjunta";
import {
  TIPOS_COMPONENTE_CATALOGACION,
  TIPOS_TIEMPO_CATALOGACION,
  type ComponenteBorradorDto,
  type ProductoBorradorDto,
  type ResumenCosteoBorradorDto,
  type ResultadoConfirmacionCatalogacionDto,
} from "@/types/catalogador/catalogadorDto";
import type { CategoryDto } from "@/types/categories/categoryDto";
import {
  ETIQUETAS_TIPO_COMPONENTE,
  ETIQUETAS_TIPO_TIEMPO,
  formatearMinutos,
  formatearMonedaMxn,
} from "@/utils/catalogadorCosteo";
import {
  normalizarMontoAlSalir,
  parsearMontoDosDecimales,
  redondearMontoDosDecimales,
  sanitizarMontoDosDecimales,
} from "@/utils/currencyInput";

interface Props {
  borrador: BorradorCatalogacionEditable | null;
  resumenCosteo: ResumenCosteoBorradorDto | null;
  categorias: readonly CategoryDto[];
  enviando: boolean;
  confirmando: boolean;
  errorConfirmacion: string;
  erroresCampos: Readonly<Record<string, string>>;
  ultimoResultado: ResultadoConfirmacionCatalogacionDto | null;
  advertenciaPortadaPostConfirmacion: string;
  imagenPortadaPreview: string;
  tieneImagenPortada: boolean;
  puedeDeshacerRefinamiento: boolean;
}

interface Emits {
  confirmar: [];
  agregarComponente: [];
  eliminarComponente: [indice: number];
  aplicarPrecioSugerido: [];
  deshacerRefinamiento: [];
  establecerPortada: [archivo: File, dataUri: string];
  quitarPortada: [];
  nuevoProducto: [];
  actualizarProducto: [
    campo: keyof ProductoBorradorDto,
    valor: ProductoBorradorDto[keyof ProductoBorradorDto],
  ];
  actualizarComponente: [
    indice: number,
    campo: keyof ComponenteBorradorDto,
    valor: ComponenteBorradorDto[keyof ComponenteBorradorDto],
  ];
}

const props = defineProps<Props>();
const emit = defineEmits<Emits>();

const detallesAbiertos = ref<Record<string, boolean>>({});
const inputPortadaRef = useTemplateRef<HTMLInputElement>("inputPortada");
const panelScrollRef = useTemplateRef<HTMLDivElement>("panelScroll");

const {
  imagen: imagenPortadaLocal,
  error: errorPortadaLocal,
  adjuntar: adjuntarPortadaLocal,
  quitar: limpiarPortadaLocal,
} = useImagenAdjunta();

const acceptImagen = TIPOS_IMAGEN_PERMITIDOS.join(",");

const PASOS_GUIA_VACIA = [
  {
    icono: FileText,
    titulo: "Ficha del producto",
    detalle: "Nombre, descripción comercial y categoría sugerida.",
  },
  {
    icono: Layers,
    titulo: "Materiales y tiempos",
    detalle: "Desglose editable reutilizando componentes que ya existen en tu catálogo.",
  },
  {
    icono: Calculator,
    titulo: "Costeo y precio sugerido",
    detalle: "Cálculo automático en MXN según tus materiales y margen de ganancia.",
  },
  {
    icono: ImageIcon,
    titulo: "Portada y confirmación",
    detalle: "Revisa y ajusta cada campo antes de guardar en una sola operación.",
  },
] as const;

const precioDifiereDeSugerido = computed(() => {
  if (!props.borrador || !props.resumenCosteo) {
    return false;
  }
  return (
    Math.abs(props.borrador.producto.precio_base_sugerido - props.resumenCosteo.precio_sugerido) >=
    0.01
  );
});

const resumenComponentes = computed(() => {
  if (!props.borrador) {
    return { reutilizados: 0, nuevos: 0 };
  }
  let reutilizados = 0;
  for (const comp of props.borrador.componentes) {
    if (typeof comp.componente_existente_id === "number" && comp.componente_existente_id > 0) {
      reutilizados += 1;
    }
  }
  return {
    reutilizados,
    nuevos: props.borrador.componentes.length - reutilizados,
  };
});

watch(
  () => props.erroresCampos,
  async (errores) => {
    const claves = Object.keys(errores);
    if (claves.length === 0) {
      return;
    }

    for (const clave of claves) {
      const match = /^comp\.([^.]+)\.unidad_medida$/.exec(clave);
      if (match) {
        detallesAbiertos.value[match[1]] = true;
      }
    }

    await nextTick();
    const primerCampo = claves[0];
    const idMapa: Record<string, string> = {
      "producto.nombre": "borrador-nombre",
      "producto.descripcion": "borrador-descripcion",
      "producto.precio_base_sugerido": "borrador-precio",
    };
    let targetId = idMapa[primerCampo];
    if (!targetId) {
      const matchComp = /^comp\.([^.]+)\.(nombre|unidad_medida|cantidad|costo_unitario_estimado)$/.exec(
        primerCampo,
      );
      if (matchComp) {
        const uid = matchComp[1];
        const campoMap: Record<string, string> = {
          nombre: `comp-nombre-${uid}`,
          unidad_medida: `comp-unidad-${uid}`,
          cantidad: `comp-cant-${uid}`,
          costo_unitario_estimado: `comp-costo-${uid}`,
        };
        targetId = campoMap[matchComp[2]];
      }
    }
    if (targetId && panelScrollRef.value) {
      const el = panelScrollRef.value.querySelector<HTMLElement>(`#${targetId}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus();
    }
  },
);

function toggleDetalles(uid: string): void {
  detallesAbiertos.value[uid] = !detallesAbiertos.value[uid];
}

function resumenSecundarioComponente(comp: ComponenteBorradorDto): string {
  const partes = [ETIQUETAS_TIPO_COMPONENTE[comp.tipo], comp.unidad_medida || "sin unidad"];
  if (comp.proveedor_sugerido?.trim()) {
    partes.push(comp.proveedor_sugerido.trim());
  }
  if (comp.requiere_pedido_previo) {
    partes.push("pedido previo");
  }
  return partes.join(" · ");
}

function leerNumeroInput(evento: Event): number | null {
  const raw = (evento.target as HTMLInputElement).value.trim();
  if (!raw) {
    return null;
  }
  const valor = Number(raw);
  return Number.isFinite(valor) ? valor : null;
}

function leerNumeroOpcional(evento: Event): number | null {
  const raw = (evento.target as HTMLInputElement).value.trim();
  if (!raw) {
    return null;
  }
  const valor = Number(raw);
  return Number.isFinite(valor) ? valor : null;
}

const precioBaseTexto = ref("");
const costosComponenteTexto = ref<Record<string, string>>({});

watch(
  () => props.borrador?.producto.precio_base_sugerido,
  (nuevo) => {
    if (nuevo === undefined || nuevo === null) {
      precioBaseTexto.value = "";
      return;
    }
    const actual = parsearMontoDosDecimales(precioBaseTexto.value);
    if (actual !== nuevo) {
      precioBaseTexto.value = String(redondearMontoDosDecimales(nuevo));
    }
  },
  { immediate: true },
);

watch(
  () =>
    (props.borrador?.componentes ?? []).map((c) => `${c._uid}:${c.costo_unitario_estimado}`),
  () => {
    const componentes = props.borrador?.componentes ?? [];
    for (const comp of componentes) {
      const actual = parsearMontoDosDecimales(costosComponenteTexto.value[comp._uid] ?? "");
      if (!(comp._uid in costosComponenteTexto.value) || actual !== comp.costo_unitario_estimado) {
        costosComponenteTexto.value[comp._uid] = String(
          redondearMontoDosDecimales(comp.costo_unitario_estimado),
        );
      }
    }
  },
  { immediate: true },
);

function onInputPrecioProducto(evento: Event): void {
  const input = evento.target as HTMLInputElement | null;
  if (!input) return;
  const limpio = sanitizarMontoDosDecimales(input.value);
  if (input.value !== limpio) input.value = limpio;
  precioBaseTexto.value = limpio;
  const valor = parsearMontoDosDecimales(limpio);
  if (valor !== null) {
    emit("actualizarProducto", "precio_base_sugerido", valor);
  }
}

function onBlurPrecioProducto(): void {
  const normalizado = normalizarMontoAlSalir(precioBaseTexto.value);
  const valor = parsearMontoDosDecimales(normalizado);
  if (valor === null) {
    precioBaseTexto.value = "0";
    emit("actualizarProducto", "precio_base_sugerido", 0);
  } else {
    precioBaseTexto.value = normalizado;
    emit("actualizarProducto", "precio_base_sugerido", valor);
  }
}

function onInputCostoComponente(indice: number, uid: string, evento: Event): void {
  const input = evento.target as HTMLInputElement | null;
  if (!input) return;
  const limpio = sanitizarMontoDosDecimales(input.value);
  if (input.value !== limpio) input.value = limpio;
  costosComponenteTexto.value[uid] = limpio;
  const valor = parsearMontoDosDecimales(limpio);
  if (valor !== null) {
    emit("actualizarComponente", indice, "costo_unitario_estimado", valor);
  }
}

function onBlurCostoComponente(indice: number, uid: string): void {
  const normalizado = normalizarMontoAlSalir(costosComponenteTexto.value[uid] ?? "");
  const valor = parsearMontoDosDecimales(normalizado);
  if (valor === null) {
    costosComponenteTexto.value[uid] = "0";
    emit("actualizarComponente", indice, "costo_unitario_estimado", 0);
  } else {
    costosComponenteTexto.value[uid] = normalizado;
    emit("actualizarComponente", indice, "costo_unitario_estimado", valor);
  }
}

function onInputNumeroComponente(
  indice: number,
  campo: "cantidad",
  evento: Event,
): void {
  const valor = leerNumeroInput(evento);
  if (valor !== null) {
    emit("actualizarComponente", indice, campo, valor);
  }
}

function onBlurNumeroComponente(
  indice: number,
  campo: "cantidad",
  evento: Event,
): void {
  const valor = leerNumeroInput(evento);
  if (valor === null) {
    emit("actualizarComponente", indice, campo, 0);
  }
}

async function onSeleccionarPortada(evento: Event): Promise<void> {
  const input = evento.target as HTMLInputElement;
  const archivo = input.files?.[0];
  input.value = "";
  if (!archivo) {
    return;
  }
  const ok = await adjuntarPortadaLocal(archivo);
  if (ok && imagenPortadaLocal.value) {
    emit("establecerPortada", archivo, imagenPortadaLocal.value.dataUri);
    limpiarPortadaLocal();
  }
}
</script>

<template>
  <section
    class="flex h-full min-h-[440px] flex-col overflow-hidden rounded-xl border border-border bg-card lg:min-h-0"
    aria-label="Borrador editable de catalogación"
  >
    <header class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
      <div>
        <h2 class="text-sm font-semibold text-foreground">Borrador del producto</h2>
        <p class="text-xs text-muted-foreground">
          Nada se guarda en tu catálogo hasta que confirmes.
        </p>
      </div>

      <div v-if="borrador && !ultimoResultado" class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Button
          v-if="puedeDeshacerRefinamiento"
          type="button"
          variant="ghost"
          size="sm"
          :disabled="enviando || confirmando"
          class="h-7 px-2 text-xs text-brand-ink hover:bg-brand-surface/50"
          @click="emit('deshacerRefinamiento')"
        >
          <Undo2 class="mr-1 h-3.5 w-3.5" />
          Deshacer cambio del agente
        </Button>
        <span class="rounded-md bg-brand-surface px-2 py-0.5 font-medium text-brand-ink tabular-nums">
          {{ resumenComponentes.reutilizados }} existentes
        </span>
        <span class="rounded-md bg-muted px-2 py-0.5 font-medium text-foreground tabular-nums">
          {{ resumenComponentes.nuevos }} nuevos
        </span>
      </div>
    </header>

    <div ref="panelScroll" class="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
      <div
        v-if="ultimoResultado"
        class="mt-4 space-y-4 rounded-xl border border-brand-ink/25 bg-brand-surface/40 p-5"
        role="status"
      >
        <div class="flex items-start gap-3">
          <CheckCircle2 class="mt-0.5 h-5 w-5 shrink-0 text-brand-ink" />
          <div class="space-y-1">
            <h3 class="text-base font-semibold text-foreground">
              Producto registrado correctamente
            </h3>
            <p class="text-sm text-muted-foreground">
              <strong class="text-foreground">{{ ultimoResultado.producto_nombre }}</strong> (ID #{{
                ultimoResultado.producto_id
              }}) ya está activo en el catálogo.
            </p>
          </div>
        </div>

        <div
          v-if="advertenciaPortadaPostConfirmacion"
          role="alert"
          class="flex items-start gap-2 rounded-lg border border-warning-border bg-warning p-3 text-xs text-warning-foreground"
        >
          <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
          <span>{{ advertenciaPortadaPostConfirmacion }}</span>
        </div>

        <dl class="grid grid-cols-2 gap-3 rounded-lg border border-border bg-card p-3 text-xs sm:grid-cols-4">
          <div>
            <dt class="text-muted-foreground">Total componentes</dt>
            <dd class="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
              {{ ultimoResultado.total_componentes }}
            </dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Nuevos creados</dt>
            <dd class="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
              {{ ultimoResultado.componentes_creados }}
            </dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Reutilizados</dt>
            <dd class="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
              {{ ultimoResultado.componentes_reutilizados }}
            </dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Portada</dt>
            <dd class="mt-0.5 text-sm font-semibold text-foreground">
              {{ ultimoResultado.imagen_registrada ? "Registrada" : "Sin imagen" }}
            </dd>
          </div>
        </dl>

        <div class="flex flex-wrap items-center gap-2">
          <Button as-child size="sm" class="bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta/90">
            <router-link :to="`/admin/products/edit/${ultimoResultado.producto_id}`">
              <ExternalLink class="mr-1.5 h-4 w-4" />
              Abrir producto en editor
            </router-link>
          </Button>
          <Button type="button" variant="outline" size="sm" @click="emit('nuevoProducto')">
            <PackagePlus class="mr-1.5 h-4 w-4" />
            Catalogar otro producto
          </Button>
        </div>
      </div>

      <div
        v-else-if="!borrador"
        class="mx-auto flex h-full max-w-md flex-col justify-center py-6"
      >
        <div class="mb-5 space-y-1">
          <p class="text-sm font-semibold text-foreground">
            Qué se generará en este borrador
          </p>
          <p class="text-xs leading-relaxed text-muted-foreground">
            Envía una foto, nota de voz, audio o descripción en la conversación de la izquierda.
            Aquí podrás ajustar cada detalle antes de guardarlo.
          </p>
        </div>

        <ul class="divide-y divide-border rounded-lg border border-border bg-muted/20">
          <li
            v-for="paso in PASOS_GUIA_VACIA"
            :key="paso.titulo"
            class="flex items-start gap-3 px-3.5 py-3"
          >
            <component
              :is="paso.icono"
              class="mt-0.5 h-4 w-4 shrink-0 text-brand-ink"
              aria-hidden="true"
            />
            <div class="min-w-0">
              <p class="text-xs font-medium text-foreground">{{ paso.titulo }}</p>
              <p class="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {{ paso.detalle }}
              </p>
            </div>
          </li>
        </ul>
      </div>

      <div v-else class="space-y-5">
        <div
          v-if="resumenCosteo"
          class="sticky top-0 z-10 -mx-4 border-b border-border bg-card/95 px-4 py-3 backdrop-blur-xs"
        >
          <div class="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/40 p-3 sm:grid-cols-4">
            <div>
              <p class="text-xs text-muted-foreground">Costo estimado</p>
              <p class="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                {{ formatearMonedaMxn(resumenCosteo.costo_total_estimado) }}
              </p>
            </div>
            <div>
              <p class="text-xs text-muted-foreground">Tiempo total</p>
              <p class="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                {{ formatearMinutos(resumenCosteo.minutos_totales_estimados) }}
              </p>
            </div>
            <div>
              <p class="text-xs text-muted-foreground">Margen aplicado</p>
              <p class="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                {{ resumenCosteo.margen_aplicado_porcentaje }}%
              </p>
            </div>
            <div>
              <p class="text-xs text-muted-foreground">Precio sugerido</p>
              <p class="mt-0.5 text-sm font-semibold tabular-nums text-brand-ink">
                {{ formatearMonedaMxn(resumenCosteo.precio_sugerido) }}
              </p>
            </div>
          </div>
        </div>

        <div
          v-if="resumenCosteo && resumenCosteo.advertencias.length > 0"
          class="space-y-1.5 rounded-lg border border-warning-border bg-warning p-3 text-xs text-warning-foreground"
          role="status"
        >
          <div class="flex items-center gap-1.5 font-medium">
            <AlertTriangle class="h-3.5 w-3.5 shrink-0" />
            <span>Observaciones antes de confirmar</span>
          </div>
          <ul class="list-disc space-y-0.5 pl-5">
            <li v-for="adv in resumenCosteo.advertencias" :key="adv">{{ adv }}</li>
          </ul>
        </div>

        <div class="space-y-3">
          <h3 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Datos del producto
          </h3>

          <input
            ref="inputPortada"
            type="file"
            :accept="acceptImagen"
            tabindex="-1"
            aria-hidden="true"
            class="sr-only"
            @change="onSeleccionarPortada"
          />

          <p
            v-if="errorPortadaLocal"
            role="alert"
            class="rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive"
          >
            {{ errorPortadaLocal }}
          </p>

          <div
            v-if="tieneImagenPortada && imagenPortadaPreview"
            class="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-2.5"
          >
            <div class="flex min-w-0 items-center gap-3">
              <img
                :src="imagenPortadaPreview"
                alt="Vista previa de portada del producto"
                class="h-14 w-14 shrink-0 rounded-md border border-border object-cover"
              />
              <div class="min-w-0 text-xs">
                <p class="font-medium text-foreground">Portada lista para registrar</p>
                <p class="text-muted-foreground">
                  Se vinculará automáticamente como imagen principal al confirmar.
                </p>
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                class="h-8 text-xs"
                @click="inputPortadaRef?.click()"
              >
                Cambiar
              </Button>
              <button
                type="button"
                class="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Quitar imagen de portada"
                @click="emit('quitarPortada')"
              >
                <X class="h-4 w-4" />
              </button>
            </div>
          </div>
          <div
            v-else
            class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground"
          >
            <div class="flex items-center gap-2">
              <ImageIcon class="h-4 w-4 shrink-0" />
              <span>Sin imagen de portada aún. Puedes subirla aquí o adjuntarla en el chat.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="h-8 text-xs"
              @click="inputPortadaRef?.click()"
            >
              <ImagePlus class="mr-1.5 h-3.5 w-3.5" />
              Subir portada
            </Button>
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <div class="space-y-1.5 sm:col-span-2">
              <Label for="borrador-nombre">Nombre del producto</Label>
              <Input
                id="borrador-nombre"
                :model-value="borrador.producto.nombre"
                maxlength="150"
                required
                :aria-invalid="Boolean(erroresCampos['producto.nombre'])"
                :aria-describedby="erroresCampos['producto.nombre'] ? 'err-producto-nombre' : undefined"
                :class="erroresCampos['producto.nombre'] ? 'border-destructive focus-visible:ring-destructive' : ''"
                @update:model-value="emit('actualizarProducto', 'nombre', String($event))"
              />
              <p
                v-if="erroresCampos['producto.nombre']"
                id="err-producto-nombre"
                class="text-xs text-destructive"
              >
                {{ erroresCampos["producto.nombre"] }}
              </p>
            </div>

            <div class="space-y-1.5 sm:col-span-2">
              <Label for="borrador-descripcion">Descripción</Label>
              <Textarea
                id="borrador-descripcion"
                :model-value="borrador.producto.descripcion"
                rows="3"
                maxlength="2000"
                required
                :aria-invalid="Boolean(erroresCampos['producto.descripcion'])"
                :aria-describedby="erroresCampos['producto.descripcion'] ? 'err-producto-desc' : undefined"
                :class="erroresCampos['producto.descripcion'] ? 'border-destructive focus-visible:ring-destructive' : ''"
                @update:model-value="emit('actualizarProducto', 'descripcion', String($event))"
              />
              <p
                v-if="erroresCampos['producto.descripcion']"
                id="err-producto-desc"
                class="text-xs text-destructive"
              >
                {{ erroresCampos["producto.descripcion"] }}
              </p>
            </div>

            <div class="space-y-1.5">
              <Label for="borrador-categoria">Categoría</Label>
              <select
                id="borrador-categoria"
                :value="borrador.producto.categoria_id_sugerida ?? ''"
                class="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                @change="
                  emit(
                    'actualizarProducto',
                    'categoria_id_sugerida',
                    ($event.target as HTMLSelectElement).value
                      ? Number(($event.target as HTMLSelectElement).value)
                      : null,
                  )
                "
              >
                <option value="">Sin categoría</option>
                <option v-for="cat in categorias" :key="cat.id" :value="cat.id">
                  {{ cat.nombre }}
                </option>
              </select>
            </div>

            <div class="space-y-1.5">
              <Label for="borrador-margen">Margen de ganancia (%)</Label>
              <Input
                id="borrador-margen"
                type="number"
                min="0"
                max="1000"
                step="0.5"
                :model-value="borrador.producto.margen_ganancia_porcentaje_sugerido ?? ''"
                class="tabular-nums"
                @input="
                  emit(
                    'actualizarProducto',
                    'margen_ganancia_porcentaje_sugerido',
                    leerNumeroOpcional($event),
                  )
                "
              />
            </div>

            <div class="space-y-1.5 sm:col-span-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <Label for="borrador-precio">Precio base (MXN)</Label>
                <button
                  v-if="precioDifiereDeSugerido && resumenCosteo"
                  type="button"
                  class="inline-flex items-center gap-1 text-xs font-medium text-brand-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  title="Actualiza el precio base al sugerido y recalcula si requiere anticipo (≥ $100 MXN o ≥ 4 h)"
                  @click="emit('aplicarPrecioSugerido')"
                >
                  <RefreshCw class="h-3 w-3" />
                  Aplicar sugerido ({{ formatearMonedaMxn(resumenCosteo.precio_sugerido) }})
                </button>
              </div>
              <input
                id="borrador-precio"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                :value="precioBaseTexto"
                :aria-invalid="Boolean(erroresCampos['producto.precio_base_sugerido'])"
                :aria-describedby="
                  erroresCampos['producto.precio_base_sugerido']
                    ? 'err-producto-precio'
                    : 'ayuda-precio-sugerido'
                "
                class="border-input placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground focus-visible:border-ring focus-visible:ring-ring/50 flex h-9 w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-base tabular-nums shadow-sm transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
                :class="
                  erroresCampos['producto.precio_base_sugerido']
                    ? 'border-destructive focus-visible:ring-destructive'
                    : ''
                "
                @input="onInputPrecioProducto($event)"
                @blur="onBlurPrecioProducto"
              />
              <p
                v-if="erroresCampos['producto.precio_base_sugerido']"
                id="err-producto-precio"
                class="text-xs text-destructive"
              >
                {{ erroresCampos["producto.precio_base_sugerido"] }}
              </p>
              <p v-else id="ayuda-precio-sugerido" class="text-xs text-muted-foreground">
                Fórmula sugerida: costo estimado × (1 + margen%). Aplicar sugerido también ajusta
                «Requiere anticipo» si supera $100 MXN o 4 h.
              </p>
            </div>

            <div class="flex items-center gap-2">
              <Checkbox
                id="borrador-permite-modificaciones"
                :checked="borrador.producto.permite_modificaciones"
                @update:checked="
                  emit('actualizarProducto', 'permite_modificaciones', Boolean($event))
                "
              />
              <Label
                for="borrador-permite-modificaciones"
                class="cursor-pointer text-xs font-normal text-foreground"
              >
                Permite modificaciones personalizadas
              </Label>
            </div>

            <div class="flex items-center gap-2">
              <Checkbox
                id="borrador-requiere-anticipo"
                :checked="borrador.producto.requiere_anticipo"
                @update:checked="emit('actualizarProducto', 'requiere_anticipo', Boolean($event))"
              />
              <Label
                for="borrador-requiere-anticipo"
                class="cursor-pointer text-xs font-normal text-foreground"
              >
                Requiere anticipo
              </Label>
            </div>
          </div>
        </div>

        <div class="space-y-3 border-t border-border pt-4">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Componentes y materiales ({{ borrador.componentes.length }})
            </h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="enviando || confirmando"
              @click="emit('agregarComponente')"
            >
              <Plus class="mr-1 h-3.5 w-3.5" />
              Agregar
            </Button>
          </div>

          <div class="space-y-3">
            <div
              v-for="(comp, indice) in borrador.componentes"
              :key="comp._uid"
              class="space-y-2.5 rounded-lg border border-border bg-muted/20 p-3"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <span
                    class="rounded px-2 py-0.5 text-xs font-medium"
                    :class="
                      comp.componente_existente_id
                        ? 'bg-brand-surface text-brand-ink'
                        : 'bg-muted text-muted-foreground'
                    "
                    :title="
                      comp.componente_existente_id
                        ? 'Se vinculará a este componente existente sin sobrescribir su registro global'
                        : 'Se creará como componente nuevo al confirmar'
                    "
                  >
                    {{
                      comp.componente_existente_id
                        ? `Existente #${comp.componente_existente_id}`
                        : "Nuevo componente"
                    }}
                  </span>
                  <span class="text-xs font-medium tabular-nums text-muted-foreground">
                    Subtotal: {{ formatearMonedaMxn(comp.cantidad * comp.costo_unitario_estimado) }}
                  </span>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  :disabled="borrador.componentes.length <= 1 || enviando || confirmando"
                  class="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                  :aria-label="`Eliminar componente ${comp.nombre || indice + 1}`"
                  @click="emit('eliminarComponente', indice)"
                >
                  <Trash2 class="h-4 w-4" />
                </Button>
              </div>

              <div class="grid gap-2 sm:grid-cols-12">
                <div class="space-y-1 sm:col-span-5">
                  <Label :for="`comp-nombre-${comp._uid}`" class="text-xs font-normal text-muted-foreground">
                    Nombre
                  </Label>
                  <Input
                    :id="`comp-nombre-${comp._uid}`"
                    type="text"
                    maxlength="150"
                    :model-value="comp.nombre"
                    :aria-invalid="Boolean(erroresCampos[`comp.${comp._uid}.nombre`])"
                    :aria-describedby="
                      erroresCampos[`comp.${comp._uid}.nombre`]
                        ? `err-comp-nombre-${comp._uid}`
                        : undefined
                    "
                    class="h-8 bg-background px-2.5 text-xs md:text-xs"
                    :class="
                      erroresCampos[`comp.${comp._uid}.nombre`]
                        ? 'border-destructive focus-visible:ring-destructive'
                        : ''
                    "
                    @update:model-value="emit('actualizarComponente', indice, 'nombre', String($event))"
                  />
                  <p
                    v-if="erroresCampos[`comp.${comp._uid}.nombre`]"
                    :id="`err-comp-nombre-${comp._uid}`"
                    class="text-xs text-destructive"
                  >
                    {{ erroresCampos[`comp.${comp._uid}.nombre`] }}
                  </p>
                </div>

                <div class="space-y-1 sm:col-span-2">
                  <Label :for="`comp-cant-${comp._uid}`" class="text-xs font-normal text-muted-foreground">
                    Cantidad
                  </Label>
                  <Input
                    :id="`comp-cant-${comp._uid}`"
                    type="number"
                    min="0.01"
                    step="0.01"
                    :model-value="comp.cantidad"
                    :aria-invalid="Boolean(erroresCampos[`comp.${comp._uid}.cantidad`])"
                    :aria-describedby="
                      erroresCampos[`comp.${comp._uid}.cantidad`]
                        ? `err-comp-cantidad-${comp._uid}`
                        : undefined
                    "
                    class="h-8 bg-background px-2 text-xs tabular-nums md:text-xs"
                    :class="
                      erroresCampos[`comp.${comp._uid}.cantidad`]
                        ? 'border-destructive focus-visible:ring-destructive'
                        : ''
                    "
                    @input="onInputNumeroComponente(indice, 'cantidad', $event)"
                    @blur="onBlurNumeroComponente(indice, 'cantidad', $event)"
                  />
                  <p
                    v-if="erroresCampos[`comp.${comp._uid}.cantidad`]"
                    :id="`err-comp-cantidad-${comp._uid}`"
                    class="text-xs text-destructive"
                  >
                    {{ erroresCampos[`comp.${comp._uid}.cantidad`] }}
                  </p>
                </div>

                <div class="space-y-1 sm:col-span-3">
                  <Label :for="`comp-costo-${comp._uid}`" class="text-xs font-normal text-muted-foreground">
                    Costo unit. (MXN)
                  </Label>
                  <input
                    :id="`comp-costo-${comp._uid}`"
                    type="text"
                    inputmode="decimal"
                    autocomplete="off"
                    :value="costosComponenteTexto[comp._uid] ?? ''"
                    :aria-invalid="
                      Boolean(erroresCampos[`comp.${comp._uid}.costo_unitario_estimado`])
                    "
                    :aria-describedby="
                      erroresCampos[`comp.${comp._uid}.costo_unitario_estimado`]
                        ? `err-comp-costo-${comp._uid}`
                        : undefined
                    "
                    class="border-input placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground focus-visible:border-ring focus-visible:ring-ring/50 flex h-8 w-full min-w-0 rounded-md border bg-background px-2 py-1 text-xs tabular-nums shadow-sm transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-xs"
                    :class="
                      erroresCampos[`comp.${comp._uid}.costo_unitario_estimado`]
                        ? 'border-destructive focus-visible:ring-destructive'
                        : ''
                    "
                    @input="onInputCostoComponente(indice, comp._uid, $event)"
                    @blur="onBlurCostoComponente(indice, comp._uid)"
                  />
                  <p
                    v-if="erroresCampos[`comp.${comp._uid}.costo_unitario_estimado`]"
                    :id="`err-comp-costo-${comp._uid}`"
                    class="text-xs text-destructive"
                  >
                    {{ erroresCampos[`comp.${comp._uid}.costo_unitario_estimado`] }}
                  </p>
                </div>

                <div class="space-y-1 sm:col-span-2">
                  <Label :for="`comp-minutos-${comp._uid}`" class="text-xs font-normal text-muted-foreground">
                    Minutos
                  </Label>
                  <Input
                    :id="`comp-minutos-${comp._uid}`"
                    type="number"
                    min="0"
                    max="10000"
                    step="1"
                    :model-value="comp.minutos_estimados ?? ''"
                    class="h-8 bg-background px-2 text-xs tabular-nums md:text-xs"
                    @input="
                      emit(
                        'actualizarComponente',
                        indice,
                        'minutos_estimados',
                        leerNumeroOpcional($event),
                      )
                    "
                  />
                </div>
              </div>

              <div class="border-t border-border/60 pt-2">
                <button
                  type="button"
                  class="flex w-full items-center justify-between gap-2 rounded-md py-1 text-left text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  :aria-expanded="Boolean(detallesAbiertos[comp._uid])"
                  @click="toggleDetalles(comp._uid)"
                >
                  <span class="truncate">
                    {{ resumenSecundarioComponente(comp) }}
                  </span>
                  <span class="inline-flex shrink-0 items-center gap-1 font-medium text-brand-ink">
                    {{ detallesAbiertos[comp._uid] ? "Ocultar detalles" : "Detalles y proveedor" }}
                    <ChevronUp v-if="detallesAbiertos[comp._uid]" class="h-3.5 w-3.5" />
                    <ChevronDown v-else class="h-3.5 w-3.5" />
                  </span>
                </button>

                <div
                  v-if="detallesAbiertos[comp._uid]"
                  class="mt-2.5 grid gap-2 sm:grid-cols-12"
                >
                  <div class="space-y-1 sm:col-span-4">
                    <Label :for="`comp-tipo-${comp._uid}`" class="text-xs font-normal text-muted-foreground">
                      Tipo
                    </Label>
                    <select
                      :id="`comp-tipo-${comp._uid}`"
                      :value="comp.tipo"
                      class="h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      @change="
                        emit(
                          'actualizarComponente',
                          indice,
                          'tipo',
                          ($event.target as HTMLSelectElement).value as ComponenteBorradorDto['tipo'],
                        )
                      "
                    >
                      <option
                        v-for="tipo in TIPOS_COMPONENTE_CATALOGACION"
                        :key="tipo"
                        :value="tipo"
                      >
                        {{ ETIQUETAS_TIPO_COMPONENTE[tipo] }}
                      </option>
                    </select>
                  </div>

                  <div class="space-y-1 sm:col-span-4">
                    <Label :for="`comp-unidad-${comp._uid}`" class="text-xs font-normal text-muted-foreground">
                      Unidad
                    </Label>
                    <Input
                      :id="`comp-unidad-${comp._uid}`"
                      type="text"
                      maxlength="50"
                      :model-value="comp.unidad_medida"
                      :aria-invalid="Boolean(erroresCampos[`comp.${comp._uid}.unidad_medida`])"
                      :aria-describedby="
                        erroresCampos[`comp.${comp._uid}.unidad_medida`]
                          ? `err-comp-unidad-${comp._uid}`
                          : undefined
                      "
                      class="h-8 bg-background px-2 text-xs md:text-xs"
                      :class="
                        erroresCampos[`comp.${comp._uid}.unidad_medida`]
                          ? 'border-destructive focus-visible:ring-destructive'
                          : ''
                      "
                      @update:model-value="
                        emit('actualizarComponente', indice, 'unidad_medida', String($event))
                      "
                    />
                    <p
                      v-if="erroresCampos[`comp.${comp._uid}.unidad_medida`]"
                      :id="`err-comp-unidad-${comp._uid}`"
                      class="text-xs text-destructive"
                    >
                      {{ erroresCampos[`comp.${comp._uid}.unidad_medida`] }}
                    </p>
                  </div>

                  <div class="space-y-1 sm:col-span-4">
                    <Label :for="`comp-ttiempo-${comp._uid}`" class="text-xs font-normal text-muted-foreground">
                      Tipo tiempo
                    </Label>
                    <select
                      :id="`comp-ttiempo-${comp._uid}`"
                      :value="comp.tipo_tiempo ?? ''"
                      class="h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      @change="
                        emit(
                          'actualizarComponente',
                          indice,
                          'tipo_tiempo',
                          (($event.target as HTMLSelectElement).value ||
                            null) as ComponenteBorradorDto['tipo_tiempo'],
                        )
                      "
                    >
                      <option value="">Sin especificar</option>
                      <option v-for="tt in TIPOS_TIEMPO_CATALOGACION" :key="tt" :value="tt">
                        {{ ETIQUETAS_TIPO_TIEMPO[tt] }}
                      </option>
                    </select>
                  </div>

                  <div class="space-y-1 sm:col-span-4">
                    <Label :for="`comp-prov-${comp._uid}`" class="text-xs font-normal text-muted-foreground">
                      Proveedor
                    </Label>
                    <Input
                      :id="`comp-prov-${comp._uid}`"
                      type="text"
                      maxlength="150"
                      :model-value="comp.proveedor_sugerido ?? ''"
                      placeholder="Opcional"
                      class="h-8 bg-background px-2 text-xs md:text-xs"
                      @update:model-value="
                        emit('actualizarComponente', indice, 'proveedor_sugerido', String($event) || null)
                      "
                    />
                  </div>

                  <div class="space-y-1 sm:col-span-8">
                    <Label :for="`comp-como-${comp._uid}`" class="text-xs font-normal text-muted-foreground">
                      Cómo se consigue / notas
                    </Label>
                    <Input
                      :id="`comp-como-${comp._uid}`"
                      type="text"
                      maxlength="500"
                      :model-value="comp.como_se_consigue ?? ''"
                      placeholder="Tienda local, papelería, elaboración en taller…"
                      class="h-8 bg-background px-2 text-xs md:text-xs"
                      @update:model-value="
                        emit('actualizarComponente', indice, 'como_se_consigue', String($event) || null)
                      "
                    />
                  </div>

                  <div class="flex h-8 items-center gap-2 sm:col-span-12">
                    <Checkbox
                      :id="`comp-pedido-previo-${comp._uid}`"
                      :checked="comp.requiere_pedido_previo"
                      @update:checked="
                        emit('actualizarComponente', indice, 'requiere_pedido_previo', Boolean($event))
                      "
                    />
                    <Label
                      :for="`comp-pedido-previo-${comp._uid}`"
                      class="cursor-pointer text-xs font-normal text-foreground"
                    >
                      Requiere pedido previo
                    </Label>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <footer
      v-if="borrador && !ultimoResultado"
      class="shrink-0 space-y-2 border-t border-border bg-card px-4 py-3"
    >
      <p
        v-if="errorConfirmacion"
        role="alert"
        class="rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive"
      >
        {{ errorConfirmacion }}
      </p>

      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-xs text-muted-foreground">
          Al confirmar se guardará el producto y sus componentes nuevos en una sola operación.
          <span class="hidden items-center gap-1 pl-1.5 lg:inline-flex">
            <kbd class="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
              Ctrl
            </kbd>
            <span>+</span>
            <kbd class="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
              Enter
            </kbd>
          </span>
        </p>
        <Button
          type="button"
          :disabled="confirmando || enviando"
          class="bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta/90"
          @click="emit('confirmar')"
        >
          <Loader2 v-if="confirmando || enviando" class="mr-1.5 h-4 w-4 animate-spin" />
          <CheckCircle2 v-else class="mr-1.5 h-4 w-4" />
          {{
            confirmando
              ? "Registrando producto…"
              : enviando
                ? "Actualizando borrador…"
                : "Confirmar y registrar producto"
          }}
        </Button>
      </div>
    </footer>
  </section>
</template>
