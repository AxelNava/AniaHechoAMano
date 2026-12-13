import { computed, readonly, ref, shallowRef } from "vue";
import { toast } from "vue-sonner";
import { ApiError } from "@/services/http/apiClient";
import { catalogadorService } from "@/services/catalogador/catalogadorService";
import { ProductApi } from "@/services/products/productApi";
import type {
  BorradorCatalogacionDto,
  ComponenteBorradorDto,
  ConfirmarCatalogacionRequest,
  GenerarBorradorCatalogacionRequest,
  MensajeCatalogadorChat,
  MensajeHistorialCatalogadorDto,
  ProductoBorradorDto,
  ResultadoConfirmacionCatalogacionDto,
} from "@/types/catalogador/catalogadorDto";
import {
  calcularResumenCosteoLocal,
  evaluarRequiereAnticipoLocal,
} from "@/utils/catalogadorCosteo";

const MAXIMO_TURNOS_HISTORIAL = 20;
const MAXIMO_TEXTO_HISTORIAL = 2000;
const RE_URL_IMAGEN_PERSISTIDA = /^(https?:\/\/\S+|\/uploads\/\S+)$/i;

export interface EnvioTurnoCatalogador {
  texto?: string;
  imagenDataUri?: string;
  imagenFile?: File | null;
  imagenUrlExterna?: string;
  audioDataUri?: string;
  audioEtiqueta?: string;
}

export interface ComponenteBorradorEditable extends ComponenteBorradorDto {
  readonly _uid: string;
}

export interface BorradorCatalogacionEditable extends Omit<BorradorCatalogacionDto, "componentes"> {
  componentes: ComponenteBorradorEditable[];
}

function crearIdMensaje(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `cat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

let contadorUidComponente = 0;

function crearUidComponente(): string {
  contadorUidComponente += 1;
  return `comp-${Date.now().toString(36)}-${contadorUidComponente}`;
}

function mensajeErrorCatalogador(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 401) {
      return "Tu sesión expiró. Inicia sesión nuevamente para continuar.";
    }
    if (err.status === 403) {
      return "Solo los administradores autorizados pueden usar el agente catalogador.";
    }
    if (err.status === 429) {
      return "Enviaste muchas solicitudes seguidas. Espera un momento antes de intentar de nuevo.";
    }
    if (err.message) {
      return err.message;
    }
  }
  if (err instanceof Error && err.name === "TimeoutError") {
    return "El agente tardó demasiado en responder. Intenta nuevamente con una imagen o audio más ligero.";
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

function clonarBorrador(
  borrador: BorradorCatalogacionDto | BorradorCatalogacionEditable,
): BorradorCatalogacionEditable {
  return {
    mensaje_asistente: borrador.mensaje_asistente,
    transcripcion_audio: borrador.transcripcion_audio ?? null,
    producto: { ...borrador.producto },
    componentes: borrador.componentes.map((comp) => ({
      ...comp,
      _uid: "_uid" in comp && typeof comp._uid === "string" ? comp._uid : crearUidComponente(),
    })),
    resumen_costeo: {
      ...borrador.resumen_costeo,
      advertencias: [...borrador.resumen_costeo.advertencias],
    },
  };
}

function serializarBorradorParaApi(
  borrador: BorradorCatalogacionEditable,
): BorradorCatalogacionDto {
  return {
    mensaje_asistente: borrador.mensaje_asistente,
    transcripcion_audio: borrador.transcripcion_audio ?? null,
    producto: { ...borrador.producto },
    componentes: borrador.componentes.map(({ _uid: _, ...comp }) => ({ ...comp })),
    resumen_costeo: {
      ...borrador.resumen_costeo,
      advertencias: [...borrador.resumen_costeo.advertencias],
    },
  };
}

function filtrarAdvertenciasManuales(advertencias: readonly string[]): string[] {
  return advertencias.filter(
    (adv) => !adv.includes("tiene costo unitario 0; verifícalo antes de confirmar."),
  );
}

export function useCatalogadorChat() {
  const mensajes = ref<MensajeCatalogadorChat[]>([]);
  const borrador = ref<BorradorCatalogacionEditable | null>(null);
  const borradorAnterior = ref<BorradorCatalogacionEditable | null>(null);
  const advertenciasServidor = ref<string[]>([]);
  const ultimoResultado = shallowRef<ResultadoConfirmacionCatalogacionDto | null>(null);
  const advertenciaPortadaPostConfirmacion = shallowRef("");
  const enviando = shallowRef(false);
  const confirmando = shallowRef(false);
  const error = shallowRef("");
  const errorConfirmacion = shallowRef("");
  const erroresCampos = ref<Record<string, string>>({});
  const categoriaInicialId = shallowRef<number | null>(null);
  const imagenPortadaFile = shallowRef<File | null>(null);
  const imagenPortadaUrl = shallowRef("");
  const imagenPortadaPreview = shallowRef("");
  const ultimoEnvioFallido = shallowRef<EnvioTurnoCatalogador | null>(null);
  const envioExitosoTick = shallowRef(0);
  const anuncioEstado = shallowRef("");

  const productApi = new ProductApi();

  const resumenCosteoVivo = computed(() => {
    if (!borrador.value) {
      return null;
    }
    return calcularResumenCosteoLocal(
      borrador.value.componentes,
      borrador.value.producto.margen_ganancia_porcentaje_sugerido,
      advertenciasServidor.value,
    );
  });

  const tieneImagenPortada = computed(
    () => Boolean(imagenPortadaFile.value) || RE_URL_IMAGEN_PERSISTIDA.test(imagenPortadaUrl.value.trim()),
  );

  const puedeDeshacerRefinamiento = computed(() => borradorAnterior.value !== null);
  const puedeReintentar = computed(() => ultimoEnvioFallido.value !== null && !enviando.value);
  const tieneCambiosSinGuardar = computed(
    () => borrador.value !== null && ultimoResultado.value === null,
  );

  function construirHistorial(): MensajeHistorialCatalogadorDto[] {
    return mensajes.value
      .filter((m) => m.texto.trim().length > 0)
      .slice(-MAXIMO_TURNOS_HISTORIAL)
      .map((m) => ({
        rol: m.rol,
        texto: m.texto.trim().slice(0, MAXIMO_TEXTO_HISTORIAL),
      }));
  }

  async function enviarTurno(entrada: EnvioTurnoCatalogador): Promise<boolean> {
    if (enviando.value || confirmando.value || ultimoResultado.value !== null) {
      return false;
    }

    const texto = entrada.texto?.trim() ?? "";
    const imagen = entrada.imagenDataUri?.trim() || entrada.imagenUrlExterna?.trim() || "";
    const audio = entrada.audioDataUri?.trim() ?? "";

    if (!texto && !imagen && !audio) {
      error.value = "Envía al menos texto, una imagen o una nota de voz.";
      return false;
    }

    error.value = "";
    errorConfirmacion.value = "";
    erroresCampos.value = {};
    ultimoResultado.value = null;
    advertenciaPortadaPostConfirmacion.value = "";

    const portadaPrevia = {
      file: imagenPortadaFile.value,
      url: imagenPortadaUrl.value,
      preview: imagenPortadaPreview.value,
    };

    if (entrada.imagenFile) {
      imagenPortadaFile.value = entrada.imagenFile;
      imagenPortadaUrl.value = "";
      imagenPortadaPreview.value = entrada.imagenDataUri ?? "";
    } else if (entrada.imagenUrlExterna?.trim()) {
      imagenPortadaFile.value = null;
      imagenPortadaUrl.value = entrada.imagenUrlExterna.trim();
      imagenPortadaPreview.value = entrada.imagenUrlExterna.trim();
    }

    const historialPrevio = construirHistorial();

    const textoVisibleUsuario =
      texto ||
      (audio && imagen
        ? "Imagen y nota de voz adjuntas."
        : audio
          ? "Nota de voz adjunta."
          : "Imagen de referencia adjunta.");

    const mensajeUsuario: MensajeCatalogadorChat = {
      id: crearIdMensaje(),
      rol: "user",
      texto: textoVisibleUsuario,
      imagenPreview: imagen || undefined,
      audioEtiqueta: audio ? (entrada.audioEtiqueta || "Nota de voz") : undefined,
      creadoEn: new Date().toISOString(),
    };

    mensajes.value = [...mensajes.value, mensajeUsuario];
    enviando.value = true;

    try {
      const payload: GenerarBorradorCatalogacionRequest = {};
      if (texto) {
        payload.descripcion = texto;
      }
      if (imagen) {
        payload.imagen = imagen;
      }
      if (audio) {
        payload.audio = audio;
      }
      if (categoriaInicialId.value !== null && !borrador.value) {
        payload.categoria_id = categoriaInicialId.value;
      }
      if (borrador.value) {
        payload.borrador_actual = {
          ...serializarBorradorParaApi(borrador.value),
          resumen_costeo: resumenCosteoVivo.value ?? borrador.value.resumen_costeo,
        };
      }
      if (historialPrevio.length > 0) {
        payload.historial = historialPrevio;
      }

      const respuesta = await catalogadorService.generarBorrador(payload);
      const eraActualizacion = borrador.value !== null;
      if (borrador.value) {
        borradorAnterior.value = clonarBorrador(borrador.value);
      }
      borrador.value = clonarBorrador(respuesta);
      advertenciasServidor.value = filtrarAdvertenciasManuales(
        respuesta.resumen_costeo.advertencias,
      );
      ultimoEnvioFallido.value = null;
      envioExitosoTick.value += 1;

      const textoAsistente =
        respuesta.mensaje_asistente?.trim() ||
        `Borrador actualizado para "${respuesta.producto.nombre}" con ${respuesta.componentes.length} componente(s).`;

      mensajes.value = [
        ...mensajes.value,
        {
          id: crearIdMensaje(),
          rol: "model",
          texto: textoAsistente,
          transcripcionAudio: respuesta.transcripcion_audio ?? null,
          resumenTurno: {
            productoNombre: respuesta.producto.nombre,
            totalComponentes: respuesta.componentes.length,
            precioSugerido: respuesta.resumen_costeo.precio_sugerido,
          },
          creadoEn: new Date().toISOString(),
        },
      ];

      anuncioEstado.value = eraActualizacion
        ? `Borrador actualizado para ${respuesta.producto.nombre} con ${respuesta.componentes.length} componentes.`
        : `Borrador generado para ${respuesta.producto.nombre} con ${respuesta.componentes.length} componentes.`;

      return true;
    } catch (err) {
      mensajes.value = mensajes.value.filter((m) => m.id !== mensajeUsuario.id);
      imagenPortadaFile.value = portadaPrevia.file;
      imagenPortadaUrl.value = portadaPrevia.url;
      imagenPortadaPreview.value = portadaPrevia.preview;
      ultimoEnvioFallido.value = entrada;
      error.value = mensajeErrorCatalogador(
        err,
        "No pudimos generar el borrador de catalogación. Intenta de nuevo.",
      );
      return false;
    } finally {
      enviando.value = false;
    }
  }

  async function reintentarUltimoTurno(): Promise<boolean> {
    if (!ultimoEnvioFallido.value) {
      return false;
    }
    const pendiente = ultimoEnvioFallido.value;
    return enviarTurno(pendiente);
  }

  function deshacerUltimoRefinamiento(): void {
    if (!borradorAnterior.value) {
      return;
    }
    borrador.value = clonarBorrador(borradorAnterior.value);
    borradorAnterior.value = null;
    erroresCampos.value = {};
    errorConfirmacion.value = "";
    anuncioEstado.value = "Se restauró la versión anterior del borrador.";
    toast.success("Se restauró la versión anterior del borrador.");
  }

  function establecerImagenPortada(archivo: File, dataUri: string): void {
    imagenPortadaFile.value = archivo;
    imagenPortadaUrl.value = "";
    imagenPortadaPreview.value = dataUri;
  }

  function quitarImagenPortada(): void {
    imagenPortadaFile.value = null;
    imagenPortadaUrl.value = "";
    imagenPortadaPreview.value = "";
  }

  function limpiarErrorCampo(clave: string): void {
    if (clave in erroresCampos.value) {
      const copia = { ...erroresCampos.value };
      delete copia[clave];
      erroresCampos.value = copia;
      if (Object.keys(copia).length === 0) {
        errorConfirmacion.value = "";
      }
    }
  }

  function actualizarProducto<K extends keyof ProductoBorradorDto>(
    campo: K,
    valor: ProductoBorradorDto[K],
  ): void {
    if (!borrador.value) {
      return;
    }
    borrador.value.producto[campo] = valor;
    limpiarErrorCampo(`producto.${String(campo)}`);
  }

  function actualizarComponente<K extends keyof ComponenteBorradorDto>(
    indice: number,
    campo: K,
    valor: ComponenteBorradorDto[K],
  ): void {
    const comp = borrador.value?.componentes[indice];
    if (!comp) {
      return;
    }
    const editable: ComponenteBorradorDto = comp;
    editable[campo] = valor;
    limpiarErrorCampo(`comp.${comp._uid}.${String(campo)}`);
  }

  function agregarComponente(): void {
    if (!borrador.value) {
      return;
    }
    if (borrador.value.componentes.length >= 40) {
      errorConfirmacion.value = "El borrador permite un máximo de 40 componentes.";
      return;
    }
    borrador.value.componentes.push({
      _uid: crearUidComponente(),
      componente_existente_id: null,
      tipo: "MATERIAL",
      nombre: "",
      unidad_medida: "pieza",
      cantidad: 1,
      costo_unitario_estimado: 0,
      proveedor_sugerido: null,
      como_se_consigue: null,
      requiere_pedido_previo: false,
      tipo_tiempo: "ELABORACION_MANUAL",
      minutos_estimados: 0,
    });
  }

  function eliminarComponente(indice: number): void {
    if (!borrador.value) {
      return;
    }
    if (borrador.value.componentes.length <= 1) {
      errorConfirmacion.value = "El producto debe conservar al menos un componente.";
      return;
    }
    const [eliminado] = borrador.value.componentes.splice(indice, 1);
    if (eliminado) {
      const prefijo = `comp.${eliminado._uid}.`;
      const erroresRestantes: Record<string, string> = {};
      let huboCambioErrores = false;
      for (const [clave, valor] of Object.entries(erroresCampos.value)) {
        if (clave.startsWith(prefijo)) {
          huboCambioErrores = true;
        } else {
          erroresRestantes[clave] = valor;
        }
      }
      if (huboCambioErrores) {
        erroresCampos.value = erroresRestantes;
        if (Object.keys(erroresRestantes).length === 0) {
          errorConfirmacion.value = "";
        }
      }

      const snapshot = { ...eliminado };
      toast(`Componente "${snapshot.nombre || `#${indice + 1}`}" eliminado.`, {
        action: {
          label: "Deshacer",
          onClick: () => {
            if (!borrador.value) {
              return;
            }
            const posicion = Math.min(indice, borrador.value.componentes.length);
            borrador.value.componentes.splice(posicion, 0, snapshot);
          },
        },
      });
    }
  }

  function aplicarPrecioSugerido(): void {
    if (!borrador.value || !resumenCosteoVivo.value) {
      return;
    }
    borrador.value.producto.precio_base_sugerido = resumenCosteoVivo.value.precio_sugerido;
    borrador.value.producto.requiere_anticipo = evaluarRequiereAnticipoLocal(
      resumenCosteoVivo.value.precio_sugerido,
      resumenCosteoVivo.value.minutos_totales_estimados,
    );
    limpiarErrorCampo("producto.precio_base_sugerido");
  }

  function validarBorradorAntesDeConfirmar(actual: BorradorCatalogacionEditable): {
    mensaje: string | null;
    errores: Record<string, string>;
  } {
    const errores: Record<string, string> = {};

    if (!actual.producto.nombre.trim()) {
      errores["producto.nombre"] = "El nombre del producto es obligatorio antes de confirmar.";
    }
    if (!actual.producto.descripcion.trim()) {
      errores["producto.descripcion"] =
        "La descripción del producto es obligatoria antes de confirmar.";
    }
    if (
      !Number.isFinite(actual.producto.precio_base_sugerido) ||
      actual.producto.precio_base_sugerido < 0
    ) {
      errores["producto.precio_base_sugerido"] =
        "El precio base debe ser un número válido mayor o igual a 0.";
    }
    if (actual.componentes.length === 0) {
      return {
        mensaje: "Debes incluir al menos un componente para registrar el producto.",
        errores,
      };
    }

    for (let i = 0; i < actual.componentes.length; i += 1) {
      const comp = actual.componentes[i];
      if (!comp.nombre.trim()) {
        errores[`comp.${comp._uid}.nombre`] = `El componente #${i + 1} debe tener un nombre.`;
      }
      if (!comp.unidad_medida.trim()) {
        errores[`comp.${comp._uid}.unidad_medida`] =
          `El componente "${comp.nombre || `#${i + 1}`}" debe tener una unidad de medida.`;
      }
      if (!Number.isFinite(comp.cantidad) || comp.cantidad < 0.01) {
        errores[`comp.${comp._uid}.cantidad`] =
          `La cantidad de "${comp.nombre || `#${i + 1}`}" debe ser mayor a 0.`;
      }
      if (!Number.isFinite(comp.costo_unitario_estimado) || comp.costo_unitario_estimado < 0) {
        errores[`comp.${comp._uid}.costo_unitario_estimado`] =
          `El costo unitario de "${comp.nombre || `#${i + 1}`}" no puede ser negativo.`;
      }
    }

    const primerMensaje = Object.values(errores)[0] ?? null;
    return { mensaje: primerMensaje, errores };
  }

  async function confirmarCatalogacion(): Promise<ResultadoConfirmacionCatalogacionDto | null> {
    if (!borrador.value || confirmando.value || enviando.value) {
      return null;
    }

    errorConfirmacion.value = "";
    erroresCampos.value = {};
    advertenciaPortadaPostConfirmacion.value = "";
    const { mensaje: errorValidacion, errores } = validarBorradorAntesDeConfirmar(borrador.value);
    if (errorValidacion) {
      erroresCampos.value = errores;
      errorConfirmacion.value = errorValidacion;
      return null;
    }

    confirmando.value = true;
    try {
      const payload: ConfirmarCatalogacionRequest = {
        producto: {
          ...borrador.value.producto,
          nombre: borrador.value.producto.nombre.trim(),
          descripcion: borrador.value.producto.descripcion.trim(),
          precio_base_sugerido: Number(borrador.value.producto.precio_base_sugerido),
          margen_ganancia_porcentaje_sugerido:
            borrador.value.producto.margen_ganancia_porcentaje_sugerido ?? null,
        },
        componentes: borrador.value.componentes.map((comp) => ({
          componente_existente_id: comp.componente_existente_id ?? null,
          tipo: comp.tipo,
          nombre: comp.nombre.trim(),
          unidad_medida: comp.unidad_medida.trim(),
          cantidad: Number(comp.cantidad),
          costo_unitario_estimado: Number(comp.costo_unitario_estimado),
          proveedor_sugerido: comp.proveedor_sugerido?.trim() || null,
          como_se_consigue: comp.como_se_consigue?.trim() || null,
          requiere_pedido_previo: Boolean(comp.requiere_pedido_previo),
          tipo_tiempo: comp.tipo_tiempo ?? null,
          minutos_estimados:
            typeof comp.minutos_estimados === "number" && Number.isFinite(comp.minutos_estimados)
              ? Math.max(0, Math.round(comp.minutos_estimados))
              : null,
        })),
      };

      const urlExterna = imagenPortadaUrl.value.trim();
      if (urlExterna && RE_URL_IMAGEN_PERSISTIDA.test(urlExterna)) {
        payload.imagen_url = urlExterna;
        payload.imagen_alt = payload.producto.nombre.slice(0, 150);
      }

      let resultado = await catalogadorService.confirmarBorrador(payload);

      // Si el administrador adjuntó una foto local en el chat o borrador, la subimos como portada
      // inmediatamente después de crear el producto en el backend.
      if (imagenPortadaFile.value && !resultado.imagen_registrada) {
        const formData = new FormData();
        formData.append("imagenes", imagenPortadaFile.value);
        formData.append("imagenes_orden", "0");

        const actualizado = await productApi.updateProductWithImages(
          resultado.producto_id,
          formData,
        );
        if (actualizado) {
          resultado = { ...resultado, imagen_registrada: true };
        } else {
          const aviso =
            "El producto se registró, pero no se pudo subir la imagen de portada. Puedes subirla desde Abrir producto en editor.";
          advertenciaPortadaPostConfirmacion.value = aviso;
          toast.warning(aviso);
        }
      }

      borradorAnterior.value = null;
      ultimoResultado.value = resultado;
      anuncioEstado.value = `Producto ${resultado.producto_nombre} registrado en el catálogo.`;
      toast.success(`Producto "${resultado.producto_nombre}" registrado en el catálogo.`);
      return resultado;
    } catch (err) {
      errorConfirmacion.value = mensajeErrorCatalogador(
        err,
        "No pudimos confirmar y registrar el producto. Revisa los datos e intenta de nuevo.",
      );
      return null;
    } finally {
      confirmando.value = false;
    }
  }

  function establecerCategoriaInicial(id: number | null): void {
    categoriaInicialId.value = id;
  }

  function reiniciarSesion(): void {
    mensajes.value = [];
    borrador.value = null;
    borradorAnterior.value = null;
    advertenciasServidor.value = [];
    ultimoResultado.value = null;
    advertenciaPortadaPostConfirmacion.value = "";
    error.value = "";
    errorConfirmacion.value = "";
    erroresCampos.value = {};
    imagenPortadaFile.value = null;
    imagenPortadaUrl.value = "";
    imagenPortadaPreview.value = "";
    ultimoEnvioFallido.value = null;
    anuncioEstado.value = "Sesión del catalogador reiniciada.";
  }

  return {
    mensajes: readonly(mensajes),
    borrador,
    resumenCosteoVivo,
    ultimoResultado: readonly(ultimoResultado),
    advertenciaPortadaPostConfirmacion: readonly(advertenciaPortadaPostConfirmacion),
    enviando: readonly(enviando),
    confirmando: readonly(confirmando),
    error: readonly(error),
    errorConfirmacion: readonly(errorConfirmacion),
    erroresCampos: readonly(erroresCampos),
    categoriaInicialId: readonly(categoriaInicialId),
    imagenPortadaPreview: readonly(imagenPortadaPreview),
    tieneImagenPortada,
    puedeDeshacerRefinamiento,
    puedeReintentar,
    tieneCambiosSinGuardar,
    envioExitosoTick: readonly(envioExitosoTick),
    anuncioEstado: readonly(anuncioEstado),
    enviarTurno,
    reintentarUltimoTurno,
    deshacerUltimoRefinamiento,
    establecerImagenPortada,
    quitarImagenPortada,
    actualizarProducto,
    actualizarComponente,
    agregarComponente,
    eliminarComponente,
    aplicarPrecioSugerido,
    confirmarCatalogacion,
    establecerCategoriaInicial,
    reiniciarSesion,
  };
}
