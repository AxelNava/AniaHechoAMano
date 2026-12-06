<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import { storeToRefs } from "pinia";
import { AlertCircle, ArrowLeft, Plus, RefreshCw, RotateCcw } from "lucide-vue-next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  nombreCopiaComponente,
  useProductComponents,
  type DatosEdicionComponente,
} from "@/composables/products/useProductComponents";
import { useComponentsStore } from "@/stores/componentsStore";
import type { ComponentsDto } from "@/types/products/ComponentsDto";

const props = withDefaults(
  defineProps<{
    nombreProducto: string;
    disabled?: boolean;
    titulo?: string;
    subtitulo?: string;
  }>(),
  {
    disabled: false,
    titulo: "Componentes del producto",
    subtitulo:
      "Define la receta del producto. Agregar o quitar filas se aplica al guardar el producto.",
  },
);

// El modelo contiene SOLO filas válidas (componente elegido y cantidad > 0).
const model = defineModel<ComponentsDto[]>({ default: [] });

const componentsStore = useComponentsStore();
const {
  components: componentesDisponibles,
  isLoading,
  error: errorCatalogo,
} = storeToRefs(componentsStore);

const {
  filas,
  recetaValida,
  guardando,
  setReceta,
  agregarFila,
  quitarFila,
  seleccionarComponente,
  crearCopiaParaProducto,
  editarComponenteGlobal,
} = useProductComponents();

// Firma de la receta para evitar bucles en la sincronización modelo↔filas.
const firmaReceta = (items: ComponentsDto[]) =>
  items.map((item) => `${item.componente_id}:${item.cantidad}`).join("|");

const syncSignature = shallowRef("");
const ultimaFilaQuitada = shallowRef<{
  index: number;
  componente_id: number;
  cantidad: number;
  nombre: string;
} | null>(null);

watch(
  model,
  (nextReceta) => {
    const nextFirma = firmaReceta(nextReceta);
    if (nextFirma === syncSignature.value) return;

    syncSignature.value = nextFirma;
    setReceta(nextReceta);
    ultimaFilaQuitada.value = null;
  },
  { immediate: true, deep: true },
);

watch(
  filas,
  () => {
    const nextFirma = firmaReceta(recetaValida.value);
    if (nextFirma === syncSignature.value) return;

    syncSignature.value = nextFirma;
    model.value = recetaValida.value;
  },
  { deep: true },
);

onMounted(() => {
  // Idempotente: el store no repite el fetch si ya está cargado (`isFetched`).
  componentsStore.fetchComponents();
});

const componentePorId = computed(
  () => new Map(componentesDisponibles.value.map((componente) => [componente.id, componente])),
);

const hayFilas = computed(() => filas.value.length > 0);

const estaUsadoEnOtraFila = (id: number, index: number) =>
  filas.value.some((fila, filaIndex) => filaIndex !== index && fila.componente_id === id);

const esFilaNoDisponible = (componenteId: number | null) =>
  componenteId !== null && !componentePorId.value.has(componenteId);

const puedeEditarFila = (componenteId: number | null) =>
  componenteId !== null && componentePorId.value.has(componenteId);

const nombreFila = (componenteId: number | null, index: number) => {
  if (componenteId === null) return `fila ${index + 1}`;
  return componentePorId.value.get(componenteId)?.nombre ?? `Componente #${componenteId}`;
};

const onAgregarFila = () => {
  ultimaFilaQuitada.value = null;
  agregarFila();
};

const onQuitarFila = (index: number) => {
  const fila = filas.value[index];
  if (fila && fila.componente_id !== null) {
    const comp = componentePorId.value.get(fila.componente_id);
    ultimaFilaQuitada.value = {
      index,
      componente_id: fila.componente_id,
      cantidad: fila.cantidad,
      nombre: comp ? comp.nombre : `Componente #${fila.componente_id}`,
    };
  }
  quitarFila(index);
};

const deshacerQuitarFila = () => {
  const saved = ultimaFilaQuitada.value;
  if (!saved) return;

  const yaExiste = filas.value.some((f) => f.componente_id === saved.componente_id);
  if (!yaExiste) {
    const targetIndex = Math.min(saved.index, filas.value.length);
    filas.value.splice(targetIndex, 0, {
      uid: `restaurada-${saved.componente_id}-${Date.now()}`,
      componente_id: saved.componente_id,
      cantidad: saved.cantidad,
    });
  }
  ultimaFilaQuitada.value = null;
};

const onSeleccionComponente = (index: number, event: Event) => {
  const select = event.target as HTMLSelectElement;
  const id = Number(select.value);
  const fila = filas.value[index];

  if (!Number.isFinite(id) || !seleccionarComponente(index, id)) {
    // Revertir el valor visual del select al estado real de la fila.
    select.value = fila && fila.componente_id !== null ? String(fila.componente_id) : "";
  }
};

// ---- Modal de edición del componente (2 pasos en un mismo Dialog) ----
const modalAbierta = shallowRef(false);
const pasoModal = shallowRef<"formulario" | "confirmacion">("formulario");
const indiceEdicion = shallowRef<number | null>(null);
const intentoContinuar = shallowRef(false);
const nombreCopiaEditable = shallowRef("");
const datosEdicion = ref<DatosEdicionComponente>({
  nombre: "",
  tipo: "",
  descripcion: "",
  unidad_medida: "",
  requiere_pedido_previo: false,
});

const formularioValido = computed(
  () =>
    datosEdicion.value.nombre.trim() !== "" &&
    datosEdicion.value.tipo !== "" &&
    datosEdicion.value.unidad_medida.trim() !== "",
);

// Nombre sugerido para la copia a partir del nombre editado (o el original del store).
const nombreCopiaPrevisto = computed(() => {
  if (indiceEdicion.value === null) return "";

  const fila = filas.value[indiceEdicion.value];
  if (!fila || fila.componente_id === null) return "";

  const original = componentePorId.value.get(fila.componente_id);
  if (!original) return "";

  const base = datosEdicion.value.nombre.trim() || original.nombre;
  return nombreCopiaComponente(base, props.nombreProducto);
});

const abrirEdicion = (index: number) => {
  const fila = filas.value[index];
  if (!fila || fila.componente_id === null) return;

  const componente = componentePorId.value.get(fila.componente_id);
  if (!componente) return;

  datosEdicion.value = {
    nombre: componente.nombre,
    tipo: componente.tipo,
    descripcion: componente.descripcion ?? "",
    unidad_medida: componente.unidad_medida,
    requiere_pedido_previo: componente.requiere_pedido_previo ?? false,
  };
  indiceEdicion.value = index;
  intentoContinuar.value = false;
  nombreCopiaEditable.value = "";
  pasoModal.value = "formulario";
  modalAbierta.value = true;
};

const cerrarModal = () => {
  if (guardando.value) return;
  modalAbierta.value = false;
};

const onOpenChange = (abierto: boolean) => {
  if (!abierto) cerrarModal();
};

const continuarEdicion = () => {
  intentoContinuar.value = true;
  if (!formularioValido.value) return;
  nombreCopiaEditable.value = nombreCopiaPrevisto.value;
  pasoModal.value = "confirmacion";
};

const volverAlFormulario = () => {
  if (guardando.value) return;
  pasoModal.value = "formulario";
};

const confirmarCopia = async () => {
  if (indiceEdicion.value === null) return;

  const exito = await crearCopiaParaProducto(
    indiceEdicion.value,
    datosEdicion.value,
    props.nombreProducto,
    nombreCopiaEditable.value,
  );
  if (exito) modalAbierta.value = false;
};

const confirmarGlobal = async () => {
  if (indiceEdicion.value === null) return;

  const exito = await editarComponenteGlobal(indiceEdicion.value, datosEdicion.value);
  if (exito) modalAbierta.value = false;
};
</script>

<template>
  <section
    :aria-label="titulo"
    class="rounded-xl border border-border bg-muted/40 p-5"
  >
    <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-base font-semibold text-foreground">{{ titulo }}</h2>
        <p class="mt-1 text-sm text-muted-foreground">{{ subtitulo }}</p>
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        aria-label="Añadir componente"
        :disabled="disabled"
        class="shrink-0 border border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-surface-hover"
        @click="onAgregarFila"
      >
        <Plus class="size-4" aria-hidden="true" />
        <span>Añadir componente</span>
      </Button>
    </div>

    <div
      v-if="errorCatalogo"
      role="alert"
      class="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
    >
      <div class="flex items-center gap-2">
        <AlertCircle class="size-4 shrink-0" aria-hidden="true" />
        <span>{{ errorCatalogo }}</span>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        class="h-7 px-2.5 text-xs"
        @click="componentsStore.fetchComponents(true)"
      >
        <RefreshCw class="size-3.5" aria-hidden="true" />
        <span>Reintentar</span>
      </Button>
    </div>

    <p v-if="isLoading" class="text-sm text-muted-foreground">Cargando componentes...</p>

    <p v-else-if="!hayFilas" class="text-sm italic text-muted-foreground">
      No hay componentes en la receta.
    </p>

    <div v-else class="space-y-3">
      <div
        v-for="(fila, index) in filas"
        :key="fila.uid"
        class="flex flex-wrap items-center gap-2"
      >
        <span
          v-if="esFilaNoDisponible(fila.componente_id)"
          class="min-w-[180px] flex-1 rounded-md border border-border bg-muted px-3 py-2 text-sm text-muted-foreground"
        >
          Componente #{{ fila.componente_id }} (no disponible)
        </span>
        <select
          v-else
          :aria-label="`Componente de la fila ${index + 1}`"
          :disabled="disabled"
          class="min-w-[180px] flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground transition-colors focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          required
          @change="onSeleccionComponente(index, $event)"
        >
          <option value="" disabled :selected="fila.componente_id === null">
            Selecciona un componente
          </option>
          <option
            v-for="componente in componentesDisponibles"
            :key="componente.id"
            :value="componente.id"
            :selected="componente.id === fila.componente_id"
            :disabled="estaUsadoEnOtraFila(componente.id, index)"
          >
            {{ componente.nombre }} ({{ componente.unidad_medida }})
          </option>
        </select>

        <input
          v-model.number="fila.cantidad"
          type="number"
          min="0.01"
          step="0.01"
          required
          aria-label="Cantidad"
          :aria-description="`Cantidad para ${nombreFila(fila.componente_id, index)}`"
          placeholder="Cant."
          :disabled="disabled"
          class="w-24 rounded-md border border-input bg-background px-3 py-2 text-sm tabular-nums text-foreground transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        />

        <div class="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            :aria-label="`Editar ${nombreFila(fila.componente_id, index)}`"
            :disabled="disabled || !puedeEditarFila(fila.componente_id)"
            @click="abrirEdicion(index)"
          >
            Editar
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            :aria-label="`Quitar ${nombreFila(fila.componente_id, index)}`"
            :disabled="disabled"
            class="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
            @click="onQuitarFila(index)"
          >
            Quitar
          </Button>
        </div>
      </div>
    </div>

    <div
      v-if="ultimaFilaQuitada"
      role="status"
      class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground"
    >
      <span>Quitaste "{{ ultimaFilaQuitada.nombre }}" de la receta.</span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        class="h-7 px-2 text-xs text-brand-ink hover:bg-brand-surface"
        @click="deshacerQuitarFila"
      >
        <RotateCcw class="size-3.5" aria-hidden="true" />
        <span>Deshacer</span>
      </Button>
    </div>

    <Dialog :open="modalAbierta" @update:open="onOpenChange">
      <DialogContent class="max-h-[90dvh] overflow-y-auto">
        <template v-if="pasoModal === 'formulario'">
          <DialogHeader>
            <DialogTitle>Editar componente</DialogTitle>
            <DialogDescription>
              Ajusta los datos del componente. En el siguiente paso decidirás cómo aplicar los
              cambios en el catálogo.
            </DialogDescription>
          </DialogHeader>

          <div class="space-y-4">
            <div>
              <label
                for="edicion-componente-nombre"
                class="mb-1.5 block text-sm font-medium text-foreground"
              >
                Nombre *
              </label>
              <input
                id="edicion-componente-nombre"
                v-model="datosEdicion.nombre"
                :aria-invalid="intentoContinuar && !datosEdicion.nombre.trim()"
                :aria-describedby="
                  intentoContinuar && !datosEdicion.nombre.trim()
                    ? 'edicion-componente-nombre-error'
                    : undefined
                "
                class="w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2"
                :class="
                  intentoContinuar && !datosEdicion.nombre.trim()
                    ? 'border-destructive focus-visible:border-destructive focus-visible:ring-destructive'
                    : 'border-input focus-visible:border-ring focus-visible:ring-ring'
                "
                placeholder="Ej: Papel Crepé"
              />
              <p
                v-if="intentoContinuar && !datosEdicion.nombre.trim()"
                id="edicion-componente-nombre-error"
                role="alert"
                class="mt-1 text-xs text-destructive"
              >
                Ingresa un nombre para el componente.
              </p>
            </div>
            <div>
              <label
                for="edicion-componente-tipo"
                class="mb-1.5 block text-sm font-medium text-foreground"
              >
                Tipo *
              </label>
              <select
                id="edicion-componente-tipo"
                v-model="datosEdicion.tipo"
                :aria-invalid="intentoContinuar && !datosEdicion.tipo"
                :aria-describedby="
                  intentoContinuar && !datosEdicion.tipo
                    ? 'edicion-componente-tipo-error'
                    : undefined
                "
                class="w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2"
                :class="
                  intentoContinuar && !datosEdicion.tipo
                    ? 'border-destructive focus-visible:border-destructive focus-visible:ring-destructive'
                    : 'border-input focus-visible:border-ring focus-visible:ring-ring'
                "
              >
                <option value="" disabled>Selecciona el tipo</option>
                <option value="MATERIAL">Material / Materia Prima</option>
                <option value="ELEMENTO_ELABORADO">Elemento Pre-elaborado</option>
                <option value="SERVICIO">Servicio (Corte, Sublimado, etc.)</option>
              </select>
              <p
                v-if="intentoContinuar && !datosEdicion.tipo"
                id="edicion-componente-tipo-error"
                role="alert"
                class="mt-1 text-xs text-destructive"
              >
                Selecciona un tipo de componente.
              </p>
            </div>
            <div>
              <label
                for="edicion-componente-unidad"
                class="mb-1.5 block text-sm font-medium text-foreground"
              >
                Unidad de medida *
              </label>
              <input
                id="edicion-componente-unidad"
                v-model="datosEdicion.unidad_medida"
                :aria-invalid="intentoContinuar && !datosEdicion.unidad_medida.trim()"
                :aria-describedby="
                  intentoContinuar && !datosEdicion.unidad_medida.trim()
                    ? 'edicion-componente-unidad-error'
                    : undefined
                "
                class="w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2"
                :class="
                  intentoContinuar && !datosEdicion.unidad_medida.trim()
                    ? 'border-destructive focus-visible:border-destructive focus-visible:ring-destructive'
                    : 'border-input focus-visible:border-ring focus-visible:ring-ring'
                "
                placeholder="Ej: pliego, metro, pieza, tubo"
              />
              <p
                v-if="intentoContinuar && !datosEdicion.unidad_medida.trim()"
                id="edicion-componente-unidad-error"
                role="alert"
                class="mt-1 text-xs text-destructive"
              >
                Indica la unidad de medida.
              </p>
            </div>
            <div>
              <label
                for="edicion-componente-descripcion"
                class="mb-1.5 block text-sm font-medium text-foreground"
              >
                Descripción
              </label>
              <textarea
                id="edicion-componente-descripcion"
                v-model="datosEdicion.descripcion"
                rows="2"
                class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                placeholder="Descripción opcional"
              />
            </div>
            <div class="flex items-center gap-2 pt-1">
              <input
                id="edicion-componente-pedido-previo"
                v-model="datosEdicion.requiere_pedido_previo"
                type="checkbox"
                class="size-4 cursor-pointer rounded border-input accent-brand-cta focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              />
              <label
                for="edicion-componente-pedido-previo"
                class="cursor-pointer text-sm font-medium text-foreground"
              >
                Requiere pedido previo a proveedor
              </label>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" @click="cerrarModal">
              Cancelar
            </Button>
            <Button
              type="button"
              class="bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta-hover"
              @click="continuarEdicion"
            >
              Continuar
            </Button>
          </DialogFooter>
        </template>

        <template v-else>
          <DialogHeader>
            <DialogTitle>¿Cómo aplicar los cambios?</DialogTitle>
            <DialogDescription>
              Este componente puede usarse en otros productos. Elige si crear una copia exclusiva
              para este producto o actualizar el componente global.
            </DialogDescription>
          </DialogHeader>

          <div class="space-y-3">
            <div>
              <label
                for="edicion-componente-nombre-copia"
                class="mb-1.5 block text-sm font-medium text-foreground"
              >
                Nombre de la copia (si eliges crear copia)
              </label>
              <input
                id="edicion-componente-nombre-copia"
                v-model="nombreCopiaEditable"
                :disabled="guardando"
                class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground transition-colors focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              />
            </div>

            <p
              class="rounded-md border border-warning-border bg-warning p-3 text-sm text-warning-foreground"
            >
              Este cambio se guarda de inmediato en el catálogo de componentes. Editar el componente
              global afecta a todos los productos que lo usan.
            </p>
          </div>

          <DialogFooter class="gap-2 sm:flex-col sm:space-x-0">
            <Button
              type="button"
              :disabled="guardando || !nombreCopiaEditable.trim()"
              class="w-full bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta-hover"
              @click="confirmarCopia"
            >
              {{ guardando ? "Guardando..." : "Crear copia para este producto" }}
            </Button>
            <Button
              type="button"
              variant="outline"
              :disabled="guardando"
              class="w-full border-warning-border text-warning-foreground hover:bg-warning"
              @click="confirmarGlobal"
            >
              {{ guardando ? "Guardando..." : "Editar componente global" }}
            </Button>
            <div class="flex w-full items-center gap-2">
              <Button
                type="button"
                variant="outline"
                :disabled="guardando"
                class="flex-1"
                @click="volverAlFormulario"
              >
                <ArrowLeft class="size-4" aria-hidden="true" />
                <span>Volver</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                :disabled="guardando"
                class="flex-1"
                @click="cerrarModal"
              >
                Cancelar
              </Button>
            </div>
          </DialogFooter>
        </template>
      </DialogContent>
    </Dialog>
  </section>
</template>
