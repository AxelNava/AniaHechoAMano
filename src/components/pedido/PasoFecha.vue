<script setup lang="ts">
import { computed, watch } from "vue";
import { DisponibilidadCalendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { usePedidoCliente } from "@/composables/pedido/usePedidoCliente";
import { useDisponibilidad } from "@/composables/pedido/useDisponibilidad";
import { formatDiaISO } from "@/utils/orderDisplay";

// Paso "Fecha" (solo pedidos 100% fijos). Se muestra también cuando el tiempo
// total no está definido (0 o no calculable): la fecha se elige igual y el
// tiempo de elaboración se confirma al cotizar, así que el paso nunca bloquea.
const props = withDefaults(
  defineProps<{
    /** Minutos estimados totales; `null` o `0` = aún no hay tiempo confirmado. */
    minutosTotales?: number | null;
    /** Texto del fallo del cálculo del tiempo, si lo hubo y ya no se está reintentando. */
    errorCalculo?: string | null;
  }>(),
  { minutosTotales: null, errorCalculo: null },
);
const emit = defineEmits<{
  (e: "recalcular"): void;
}>();

const { fechaSolicitada } = usePedidoCliente();

// Sin tiempo estimado la disponibilidad se consulta con 0 minutos: el backend
// solo aplica capacidad/anticipación, no inventa una duración.
const minutosParaDisponibilidad = computed(() => props.minutosTotales ?? 0);
// `null` (no se pudo calcular) y `0` significan lo mismo para el cliente: aún
// no hay un tiempo de elaboración confirmado.
const tiempoDesconocido = computed(() => (props.minutosTotales ?? 0) <= 0);

const {
  mesVisible,
  minFecha,
  diasDisponibles,
  diasDeshabilitados,
  cargandoMes,
  evaluacion,
  evaluando,
  evaluarFecha,
} = useDisponibilidad(minutosParaDisponibilidad);

// Reevalúa la fecha (motivos/sugerencias) cada vez que cambia la selección.
watch(fechaSolicitada, (fecha) => void evaluarFecha(fecha), { immediate: true });

const seleccionarSugerencia = (dia: string) => {
  fechaSolicitada.value = dia;
};
</script>

<template>
  <div class="space-y-4">
    <div>
      <h2 class="text-text-page text-lg font-semibold">¿Para cuándo la quieres?</h2>
      <p class="text-text-page2 text-sm">
        Solo puedes elegir días con disponibilidad. La fecha se confirma cuando aceptamos el pedido.
      </p>
    </div>

    <div
      v-if="tiempoDesconocido"
      data-testid="pedido-fecha-sin-tiempo"
      class="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200"
      role="status"
    >
      <p class="font-medium">Aún no tenemos un tiempo estimado para tu pedido.</p>
      <p class="mt-1">
        Puedes elegir la fecha ahora. El tiempo de elaboración y la fecha de entrega se confirman al
        cotizar.
      </p>
      <p v-if="errorCalculo" class="mt-2" role="alert" data-testid="pedido-fecha-error-calculo">
        {{ errorCalculo }}
        La confirmación de tiempo vuelve a intentarlo al recalcular o al cotizar.
      </p>
      <Button variant="outline" type="button" class="mt-3" @click="emit('recalcular')">
        Reintentar cálculo
      </Button>
    </div>

    <div class="flex flex-col items-start gap-6 md:flex-row">
      <div class="relative">
        <DisponibilidadCalendar
          v-model:mes-visible="mesVisible"
          v-model:fecha-seleccionada="fechaSolicitada"
          :dias-disponibles="diasDisponibles"
          :dias-deshabilitados="diasDeshabilitados"
          :min-fecha="minFecha"
        />
        <div
          v-if="cargandoMes"
          class="bg-background/60 absolute inset-0 flex items-center justify-center rounded-md text-sm"
          role="status"
        >
          Cargando disponibilidad...
        </div>
      </div>

      <div class="min-w-0 flex-1 space-y-3">
        <div
          v-if="fechaSolicitada"
          class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900"
        >
          <p class="text-text-page2 text-xs uppercase tracking-wide">Fecha elegida</p>
          <p class="text-text-page font-medium capitalize">{{ formatDiaISO(fechaSolicitada) }}</p>

          <p v-if="evaluando" class="text-text-page2 mt-2 text-sm">Revisando disponibilidad...</p>

          <div v-else-if="evaluacion && !evaluacion.disponible" class="mt-2 space-y-2">
            <p class="text-sm font-medium text-red-600">Ese día ya no está disponible.</p>
            <ul v-if="evaluacion.motivos.length" class="text-text-page2 list-disc pl-4 text-xs">
              <li v-for="(motivo, i) in evaluacion.motivos" :key="i">{{ motivo }}</li>
            </ul>
            <div v-if="evaluacion.sugerencias.length" class="space-y-1">
              <p class="text-text-page2 text-xs">Fechas cercanas disponibles:</p>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="dia in evaluacion.sugerencias"
                  :key="dia"
                  type="button"
                  class="bg-primary/15 text-text-page hover:bg-primary/30 rounded-md px-2 py-1 text-xs font-medium transition-colors"
                  @click="seleccionarSugerencia(dia)"
                >
                  {{ formatDiaISO(dia) }}
                </button>
              </div>
            </div>
          </div>

          <p v-else-if="evaluacion?.disponible" class="mt-2 text-sm font-medium text-green-600">
            ¡Disponible! Continúa para revisar el resumen.
          </p>
        </div>

        <p v-else class="text-text-page2 text-sm">Selecciona un día resaltado en el calendario.</p>
      </div>
    </div>
  </div>
</template>
