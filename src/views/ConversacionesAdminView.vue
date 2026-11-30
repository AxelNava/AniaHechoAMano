<script setup lang="ts">
import { onMounted, ref, shallowRef } from "vue";
import {
  cerrarConversacionAdmin,
  listarConversacionesAdmin,
  obtenerConversacionAdmin,
  type ConversacionAdminDetalle,
  type ConversacionAdminResumen,
  type EstadoConversacionBot,
} from "@/services/chat/botService";

// ────────────────────────────────────────────────────────────────────────────
// Panel de administración de conversaciones del chatbot (T11): lista hilos,
// resalta derivaciones (`HANDOFF`), muestra el historial y permite cerrar.
// ────────────────────────────────────────────────────────────────────────────

type FiltroEstado = "TODAS" | EstadoConversacionBot;

const FILTROS: { valor: FiltroEstado; etiqueta: string }[] = [
  { valor: "TODAS", etiqueta: "Todas" },
  { valor: "HANDOFF", etiqueta: "Derivadas" },
  { valor: "ACTIVA", etiqueta: "Activas" },
  { valor: "CERRADA", etiqueta: "Cerradas" },
];

const ETIQUETA_ESTADO: Record<EstadoConversacionBot, string> = {
  ACTIVA: "Activa",
  HANDOFF: "Derivada",
  CERRADA: "Cerrada",
};

const CLASE_ESTADO: Record<EstadoConversacionBot, string> = {
  ACTIVA: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  HANDOFF: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200",
  CERRADA: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
};

const filtro = shallowRef<FiltroEstado>("TODAS");
const conversaciones = ref<ConversacionAdminResumen[]>([]);
const detalle = ref<ConversacionAdminDetalle | null>(null);
const cargandoLista = shallowRef(false);
const cargandoDetalle = shallowRef(false);
const cerrando = shallowRef(false);
const error = shallowRef("");

async function cargarLista(): Promise<void> {
  cargandoLista.value = true;
  error.value = "";
  try {
    const estadoParam = filtro.value === "TODAS" ? undefined : filtro.value;
    conversaciones.value = await listarConversacionesAdmin(estadoParam);
  } catch (err) {
    error.value =
      err instanceof Error ? err.message : "No pudimos cargar las conversaciones del chatbot.";
  } finally {
    cargandoLista.value = false;
  }
}

async function seleccionarFiltro(nuevo: FiltroEstado): Promise<void> {
  filtro.value = nuevo;
  detalle.value = null;
  await cargarLista();
}

async function seleccionarConversacion(id: string): Promise<void> {
  cargandoDetalle.value = true;
  error.value = "";
  try {
    detalle.value = await obtenerConversacionAdmin(id);
  } catch (err) {
    error.value =
      err instanceof Error ? err.message : "No pudimos abrir el detalle de la conversación.";
  } finally {
    cargandoDetalle.value = false;
  }
}

async function cerrarSeleccionada(): Promise<void> {
  if (!detalle.value || detalle.value.estado === "CERRADA" || cerrando.value) return;

  cerrando.value = true;
  error.value = "";
  try {
    const id = detalle.value.id;
    await cerrarConversacionAdmin(id);
    detalle.value = { ...detalle.value, estado: "CERRADA" };
    conversaciones.value = conversaciones.value.map((c) =>
      c.id === id ? { ...c, estado: "CERRADA" } : c,
    );
  } catch (err) {
    error.value =
      err instanceof Error ? err.message : "No pudimos cerrar la conversación.";
  } finally {
    cerrando.value = false;
  }
}

onMounted(() => {
  void cargarLista();
});
</script>

<template>
  <section class="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold text-gray-900 dark:text-gray-100">
          Conversaciones del asistente
        </h1>
        <p class="text-sm text-gray-600 dark:text-gray-400">
          Revisa consultas del chatbot y atiende las conversaciones derivadas a humano.
        </p>
      </div>

      <div class="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
        <button
          v-for="item in FILTROS"
          :key="item.valor"
          type="button"
          :data-test="`filtro-${item.valor}`"
          :class="[
            'rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
            filtro === item.valor
              ? 'bg-pink-600 text-white'
              : 'border border-gray-200 bg-white text-gray-700 hover:bg-pink-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200',
          ]"
          @click="seleccionarFiltro(item.valor)"
        >
          {{ item.etiqueta }}
        </button>
      </div>
    </header>

    <p
      v-if="error"
      role="alert"
      class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
    >
      {{ error }}
    </p>

    <div class="grid gap-6 md:grid-cols-3">
      <div
        class="flex flex-col divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900"
      >
        <p v-if="cargandoLista" class="p-4 text-sm text-gray-500">Cargando conversaciones…</p>
        <p v-else-if="conversaciones.length === 0" class="p-4 text-sm text-gray-500">
          No hay conversaciones en este estado.
        </p>

        <button
          v-for="conv in conversaciones"
          :key="conv.id"
          type="button"
          :data-test="`conv-item-${conv.id}`"
          :class="[
            'flex flex-col gap-1 p-4 text-left transition-colors hover:bg-pink-50/50 dark:hover:bg-gray-800/70',
            detalle?.id === conv.id ? 'bg-pink-50 dark:bg-gray-800' : '',
          ]"
          @click="seleccionarConversacion(conv.id)"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="font-medium text-gray-900 dark:text-gray-100">
              {{ conv.cliente_nombre }}
            </span>
            <span
              :class="[
                'rounded-full px-2 py-0.5 text-xs font-medium',
                CLASE_ESTADO[conv.estado],
              ]"
            >
              {{ ETIQUETA_ESTADO[conv.estado] }}
            </span>
          </div>
          <p class="line-clamp-2 text-xs text-gray-600 dark:text-gray-400">
            {{ conv.ultimo_mensaje ?? "Sin mensajes registrados." }}
          </p>
        </button>
      </div>

      <div
        class="flex min-h-80 flex-col rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900 md:col-span-2"
      >
        <p v-if="cargandoDetalle" class="text-sm text-gray-500">Cargando mensajes…</p>
        <p v-else-if="!detalle" class="text-sm text-gray-500">
          Selecciona una conversación para leer el historial completo.
        </p>

        <template v-else>
          <div
            class="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3 dark:border-gray-800"
          >
            <div>
              <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
                {{ detalle.cliente_nombre }}
              </h2>
              <p v-if="detalle.cliente_telefono" class="text-xs text-gray-500">
                Tel: {{ detalle.cliente_telefono }}
              </p>
            </div>

            <div class="flex items-center gap-2">
              <span
                :class="[
                  'rounded-full px-2.5 py-1 text-xs font-medium',
                  CLASE_ESTADO[detalle.estado],
                ]"
              >
                {{ ETIQUETA_ESTADO[detalle.estado] }}
              </span>
              <button
                v-if="detalle.estado !== 'CERRADA'"
                type="button"
                data-test="conv-cerrar"
                :disabled="cerrando"
                class="rounded-lg border border-gray-300 px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
                @click="cerrarSeleccionada"
              >
                Marcar como cerrada
              </button>
            </div>
          </div>

          <div class="flex flex-1 flex-col gap-3 overflow-y-auto">
            <article
              v-for="msg in detalle.mensajes"
              :key="msg.id"
              :class="[
                'max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm',
                msg.rol === 'CLIENTE'
                  ? 'self-end bg-pink-600 text-white'
                  : 'self-start bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-100',
              ]"
            >
              <p class="whitespace-pre-wrap break-words">{{ msg.texto }}</p>
            </article>
          </div>
        </template>
      </div>
    </div>
  </section>
</template>
