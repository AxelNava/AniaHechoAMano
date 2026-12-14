<script setup lang="ts">
import { type HTMLAttributes, computed, useTemplateRef } from 'vue'
import { cva } from 'class-variance-authority'
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-vue-next'
import { cn } from '@/lib/utils'
import { capitalizeFirst, formatDiaISO } from '@/utils/orderDisplay'
import { Button } from '../button'
import type { CeldaDia, DiaISO, MesISO } from './types'

/**
 * Calendario mensual PRESENTACIONAL y CONTROLADO.
 *
 * No conoce el API ni el composable `useDisponibilidad` (Fase 5). El padre le
 * pasa el mes visible, la disponibilidad de los días y la selección; el
 * componente solo pinta el grid y emite navegación/selección.
 *
 * Reglas de selección (un día es seleccionable si se cumplen todas):
 *  - `minFecha` no definida, o el día es >= `minFecha`.
 *  - `diasDisponibles` no definida (lista blanca opcional), o incluye el día.
 *  - `diasDeshabilitados` no incluye el día (lista negra).
 *
 * Ambos `mesVisible` y `fechaSeleccionada` soportan `v-model`.
 */
const props = defineProps<{
  /** Mes visible, formato `YYYY-MM`. Soporta `v-model:mesVisible`. */
  mesVisible: MesISO
  /** Día seleccionado `YYYY-MM-DD` o null. Soporta `v-model:fechaSeleccionada`. */
  fechaSeleccionada?: DiaISO | null
  /** Lista blanca opcional: si se provee, SOLO estos días son seleccionables. */
  diasDisponibles?: DiaISO[]
  /** Lista negra: estos días quedan deshabilitados aunque estén disponibles. */
  diasDeshabilitados?: DiaISO[]
  /**
   * Marca visual (opcional): estos días se pintan distinto pero SIGUEN siendo
   * seleccionables (p.ej. días bloqueados en la agenda del admin, donde el clic
   * abre el diálogo para eliminar el bloqueo). No confundir con
   * `diasDeshabilitados`, que sí impide la selección.
   */
  diasResaltados?: DiaISO[]
  /** Día mínimo seleccionable `YYYY-MM-DD` (p.ej. lead time). */
  minFecha?: DiaISO
  /** Muestra estado de carga mientras se recalcula la disponibilidad del mes. */
  cargando?: boolean
  class?: HTMLAttributes['class']
}>()

const emit = defineEmits<{
  (e: 'update:mesVisible', mes: MesISO): void
  (e: 'update:fechaSeleccionada', dia: DiaISO): void
}>()

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]
const DIAS_SEMANA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

const ahora = new Date()
const mesHoy: MesISO = `${ahora.getFullYear()}-${pad2(ahora.getMonth() + 1)}`
const isoHoy = `${mesHoy}-${pad2(ahora.getDate())}`
const esMesActual = computed(() => props.mesVisible === mesHoy)
const mostrarLeyendaBloqueado = computed(() => props.diasResaltados !== undefined)
const mostrarLeyendaNoDisponible = computed(
  () =>
    props.diasDisponibles !== undefined ||
    (props.diasDeshabilitados?.length ?? 0) > 0 ||
    props.minFecha !== undefined,
)

const partesMes = computed(() => {
  const [anio, mes] = props.mesVisible.split('-').map(Number)

  return { anio, mes: (mes || 1) - 1 } // mes 0-based para Date
})

const etiquetaMes = computed(() => `${MESES[partesMes.value.mes]} ${partesMes.value.anio}`)

function esSeleccionable(iso: DiaISO): boolean {
  if (props.minFecha && iso < props.minFecha) return false
  if (props.diasDisponibles && !props.diasDisponibles.includes(iso)) return false
  if (props.diasDeshabilitados?.includes(iso)) return false

  return true
}

const celdas = computed(() => {
  const { anio, mes } = partesMes.value
  const primerDiaSemana = new Date(anio, mes, 1).getDay() // 0=Dom
  const diasEnMes = new Date(anio, mes + 1, 0).getDate()

  const resultado: { clave: string; dia: CeldaDia | null }[] = []

  for (let i = 0; i < primerDiaSemana; i++) {
    resultado.push({ clave: `vacio-inicio-${i}`, dia: null })
  }

  for (let d = 1; d <= diasEnMes; d++) {
    const iso = `${anio}-${pad2(mes + 1)}-${pad2(d)}`
    resultado.push({
      clave: iso,
      dia: {
        iso,
        dia: d,
        seleccionable: esSeleccionable(iso),
        seleccionado: props.fechaSeleccionada === iso,
        esHoy: iso === isoHoy,
        resaltado: props.diasResaltados?.includes(iso) ?? false,
      },
    })
  }

  let relleno = 0
  while (resultado.length % 7 !== 0) {
    resultado.push({ clave: `vacio-fin-${relleno++}`, dia: null })
  }

  return resultado
})

const diaVariants = cva(
  'mx-auto flex size-11 sm:size-9 items-center justify-center rounded-md text-sm tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
  {
    variants: {
      estado: {
        normal: 'text-foreground hover:bg-accent hover:text-accent-foreground cursor-pointer',
        seleccionado:
          'bg-brand-cta text-brand-cta-foreground hover:bg-brand-cta-hover cursor-pointer font-semibold',
        deshabilitado: 'text-muted-foreground/45 line-through cursor-not-allowed',
      },
    },
    defaultVariants: {
      estado: 'normal',
    },
  },
)

const gridRef = useTemplateRef<HTMLElement>('gridDias')

function etiquetaDia(dia: CeldaDia): string {
  const partes = [capitalizeFirst(formatDiaISO(dia.iso))]
  if (dia.esHoy) partes.push('hoy')
  if (dia.resaltado) partes.push('bloqueado')
  return partes.join(', ')
}

function moverFocoDia(evento: KeyboardEvent, isoActual: DiaISO) {
  const desplazamientos: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -7,
    ArrowDown: 7,
  }

  const botones = Array.from(
    gridRef.value?.querySelectorAll<HTMLButtonElement>('button[data-iso]:not(:disabled)') ?? [],
  )
  if (!botones.length) return

  if (evento.key === 'Home') {
    evento.preventDefault()
    botones[0]?.focus()
    return
  }
  if (evento.key === 'End') {
    evento.preventDefault()
    botones[botones.length - 1]?.focus()
    return
  }

  const delta = desplazamientos[evento.key]
  if (!delta) return

  evento.preventDefault()
  const { anio, mes } = partesMes.value
  const diaActual = Number(isoActual.slice(8, 10))
  const diasEnMes = new Date(anio, mes + 1, 0).getDate()

  // Busca el siguiente día habilitado en la dirección pedida dentro del mes visible.
  let candidato = diaActual + delta
  while (candidato >= 1 && candidato <= diasEnMes) {
    const isoDestino = `${anio}-${pad2(mes + 1)}-${pad2(candidato)}`
    const boton = botones.find((b) => b.dataset.iso === isoDestino)
    if (boton) {
      boton.focus()
      return
    }
    candidato += delta > 0 ? 1 : -1
  }
}

const diaFocoInicial = computed<DiaISO | null>(() => {
  const seleccionableActual = celdas.value.find(
    (c) => c.dia && c.dia.seleccionable && c.dia.seleccionado,
  )?.dia
  if (seleccionableActual) return seleccionableActual.iso

  const primeroSeleccionable = celdas.value.find((c) => c.dia && c.dia.seleccionable)?.dia
  return primeroSeleccionable?.iso ?? null
})

function esDiaTabulable(dia: CeldaDia): boolean {
  return dia.seleccionable && dia.iso === diaFocoInicial.value
}

function estadoCelda(dia: CeldaDia): 'normal' | 'seleccionado' | 'deshabilitado' {
  if (!dia.seleccionable) return 'deshabilitado'
  if (dia.seleccionado) return 'seleccionado'

  return 'normal'
}

function irAMes(delta: number) {
  const { anio, mes } = partesMes.value
  const destino = new Date(anio, mes + delta, 1)
  emit('update:mesVisible', `${destino.getFullYear()}-${pad2(destino.getMonth() + 1)}`)
}

function irAHoy() {
  emit('update:mesVisible', mesHoy)
}

function seleccionar(dia: CeldaDia) {
  if (!dia.seleccionable) return
  emit('update:fechaSeleccionada', dia.iso)
}
</script>

<template>
  <div :class="cn('w-full max-w-xs select-none', props.class)">
    <div class="mb-3 flex items-center justify-between gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-11 sm:size-9"
        aria-label="Mes anterior"
        @click="irAMes(-1)"
      >
        <ChevronLeft class="size-4" />
      </Button>
      <div class="flex items-center gap-2">
        <span class="text-sm font-medium capitalize" aria-live="polite" aria-atomic="true">
          {{ etiquetaMes }}
        </span>
        <Button
          v-if="!esMesActual"
          type="button"
          variant="outline"
          size="sm"
          class="h-7 px-2 text-xs"
          @click="irAHoy"
        >
          Hoy
        </Button>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-11 sm:size-9"
        aria-label="Mes siguiente"
        @click="irAMes(1)"
      >
        <ChevronRight class="size-4" />
      </Button>
    </div>

    <div class="mb-1 grid grid-cols-7 gap-0.5 sm:gap-1">
      <span
        v-for="etiqueta in DIAS_SEMANA"
        :key="etiqueta"
        class="text-muted-foreground text-center text-xs font-medium"
      >
        {{ etiqueta }}
      </span>
    </div>

    <div class="relative">
      <div
        ref="gridDias"
        class="grid grid-cols-7 gap-0.5 sm:gap-1"
        :class="{ 'opacity-45 pointer-events-none': props.cargando }"
      >
        <template v-for="celda in celdas" :key="celda.clave">
          <div v-if="!celda.dia" />
          <button
            v-else
            type="button"
            :data-iso="celda.dia.iso"
            :tabindex="esDiaTabulable(celda.dia) ? 0 : -1"
            :disabled="!celda.dia.seleccionable || props.cargando"
            :aria-pressed="celda.dia.seleccionado"
            :aria-label="etiquetaDia(celda.dia)"
            :class="[
              diaVariants({ estado: estadoCelda(celda.dia) }),
              celda.dia.esHoy && celda.dia.seleccionable && !celda.dia.seleccionado
                ? 'ring-ring ring-1'
                : '',
              celda.dia.resaltado && !celda.dia.seleccionado
                ? 'bg-destructive/10 text-destructive ring-destructive/60 font-medium ring-1'
                : '',
            ]"
            @click="seleccionar(celda.dia)"
            @keydown="moverFocoDia($event, celda.dia.iso)"
          >
            {{ celda.dia.dia }}
          </button>
        </template>
      </div>

      <div
        v-if="props.cargando"
        role="status"
        aria-live="polite"
        class="bg-card/75 text-foreground absolute inset-0 flex items-center justify-center gap-2 rounded-md text-xs font-medium backdrop-blur-[1px]"
      >
        <Loader2 class="size-4 animate-spin" aria-hidden="true" />
        <span>Actualizando disponibilidad…</span>
      </div>
    </div>

    <div
      class="text-muted-foreground mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs"
      aria-hidden="true"
    >
      <span class="inline-flex items-center gap-1">
        <span class="bg-brand-cta inline-block size-2.5 rounded-xs" />
        Seleccionado
      </span>
      <span class="inline-flex items-center gap-1">
        <span class="ring-ring inline-block size-2.5 rounded-xs ring-1" />
        Hoy
      </span>
      <span v-if="mostrarLeyendaBloqueado" class="inline-flex items-center gap-1">
        <span class="bg-destructive/15 ring-destructive/60 inline-block size-2.5 rounded-xs ring-1" />
        Bloqueado
      </span>
      <span v-if="mostrarLeyendaNoDisponible" class="inline-flex items-center gap-1">
        <span class="line-through opacity-60">12</span>
        No disponible
      </span>
    </div>
  </div>
</template>
