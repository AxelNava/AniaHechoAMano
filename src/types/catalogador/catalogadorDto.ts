export const TIPOS_COMPONENTE_CATALOGACION = [
  "MATERIAL",
  "ELEMENTO_ELABORADO",
  "SERVICIO",
] as const;

export type TipoComponenteCatalogacion = (typeof TIPOS_COMPONENTE_CATALOGACION)[number];

export const TIPOS_TIEMPO_CATALOGACION = [
  "OBTENCION_PROVEEDOR",
  "ELABORACION_MANUAL",
  "DISENO",
] as const;

export type TipoTiempoCatalogacion = (typeof TIPOS_TIEMPO_CATALOGACION)[number];

export interface ComponenteBorradorDto {
  componente_existente_id?: number | null;
  tipo: TipoComponenteCatalogacion;
  nombre: string;
  unidad_medida: string;
  cantidad: number;
  costo_unitario_estimado: number;
  proveedor_sugerido?: string | null;
  como_se_consigue?: string | null;
  requiere_pedido_previo: boolean;
  tipo_tiempo?: TipoTiempoCatalogacion | null;
  minutos_estimados?: number | null;
}

export interface ProductoBorradorDto {
  nombre: string;
  descripcion: string;
  categoria_id_sugerida?: number | null;
  categoria_nombre_sugerida?: string | null;
  margen_ganancia_porcentaje_sugerido?: number | null;
  precio_base_sugerido: number;
  permite_modificaciones: boolean;
  requiere_anticipo: boolean;
}

export interface ResumenCosteoBorradorDto {
  costo_total_estimado: number;
  minutos_totales_estimados: number;
  margen_aplicado_porcentaje: number;
  precio_sugerido: number;
  advertencias: string[];
}

export interface BorradorCatalogacionDto {
  mensaje_asistente?: string;
  transcripcion_audio?: string | null;
  producto: ProductoBorradorDto;
  componentes: ComponenteBorradorDto[];
  resumen_costeo: ResumenCosteoBorradorDto;
}

export interface MensajeHistorialCatalogadorDto {
  rol: "user" | "model";
  texto: string;
}

export interface GenerarBorradorCatalogacionRequest {
  imagen?: string;
  descripcion?: string;
  audio?: string;
  instrucciones_admin?: string;
  categoria_id?: number;
  borrador_actual?: BorradorCatalogacionDto;
  historial?: MensajeHistorialCatalogadorDto[];
}

export interface ConfirmarCatalogacionRequest {
  producto: ProductoBorradorDto;
  componentes: ComponenteBorradorDto[];
  imagen_url?: string;
  imagen_alt?: string;
}

export interface ResultadoConfirmacionCatalogacionDto {
  readonly producto_id: number;
  readonly producto_nombre: string;
  readonly componentes_creados: number;
  readonly componentes_reutilizados: number;
  readonly total_componentes: number;
  readonly imagen_registrada: boolean;
}

export interface MensajeCatalogadorChat {
  id: string;
  rol: "user" | "model";
  texto: string;
  imagenPreview?: string;
  audioEtiqueta?: string;
  transcripcionAudio?: string | null;
  resumenTurno?: {
    productoNombre: string;
    totalComponentes: number;
    precioSugerido: number;
  };
  creadoEn: string;
}
