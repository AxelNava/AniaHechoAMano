import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCatalogadorChat } from "@/composables/catalogador/useCatalogadorChat";
import { catalogadorService } from "@/services/catalogador/catalogadorService";
import { ProductApi } from "@/services/products/productApi";
import type {
  BorradorCatalogacionDto,
  ResultadoConfirmacionCatalogacionDto,
} from "@/types/catalogador/catalogadorDto";

vi.mock("vue-sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  }),
}));

const borradorMock: BorradorCatalogacionDto = {
  mensaje_asistente: "Preparé el borrador de la piñata artesanal.",
  transcripcion_audio: "Piñata de estrella con papel metálico dorado.",
  producto: {
    nombre: "Piñata estrella dorada",
    descripcion: "Piñata artesanal de cartón y papel metálico dorado de 60 cm.",
    categoria_id_sugerida: 1,
    categoria_nombre_sugerida: "Adornos de fiesta",
    margen_ganancia_porcentaje_sugerido: 100,
    precio_base_sugerido: 200,
    permite_modificaciones: true,
    requiere_anticipo: true,
  },
  componentes: [
    {
      componente_existente_id: 12,
      tipo: "MATERIAL",
      nombre: "Papel metálico dorado",
      unidad_medida: "pliego",
      cantidad: 4,
      costo_unitario_estimado: 15,
      proveedor_sugerido: "Papelería Centro",
      como_se_consigue: "Compra local",
      requiere_pedido_previo: false,
      tipo_tiempo: "OBTENCION_PROVEEDOR",
      minutos_estimados: 20,
    },
    {
      componente_existente_id: null,
      tipo: "ELEMENTO_ELABORADO",
      nombre: "Estructura de cartón",
      unidad_medida: "pieza",
      cantidad: 1,
      costo_unitario_estimado: 40,
      proveedor_sugerido: null,
      como_se_consigue: "Armado en taller",
      requiere_pedido_previo: false,
      tipo_tiempo: "ELABORACION_MANUAL",
      minutos_estimados: 120,
    },
  ],
  resumen_costeo: {
    costo_total_estimado: 100,
    minutos_totales_estimados: 140,
    margen_aplicado_porcentaje: 100,
    precio_sugerido: 200,
    advertencias: [],
  },
};

describe("useCatalogadorChat", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("genera borrador inicial con texto, imagen y audio y envía borrador_actual al refinar", async () => {
    const generarSpy = vi
      .spyOn(catalogadorService, "generarBorrador")
      .mockResolvedValue(borradorMock);

    const chat = useCatalogadorChat();
    const archivoImagen = new File(["img"], "pinata.jpg", { type: "image/jpeg" });

    const ok1 = await chat.enviarTurno({
      texto: "Quiero catalogar esta piñata",
      imagenDataUri: "data:image/jpeg;base64,AAAA",
      imagenFile: archivoImagen,
      audioDataUri: "data:audio/webm;base64,BBBB",
      audioEtiqueta: "Nota de voz (00:12)",
    });

    expect(ok1).toBe(true);
    expect(generarSpy).toHaveBeenCalledTimes(1);
    expect(generarSpy.mock.calls[0][0]).toMatchObject({
      descripcion: "Quiero catalogar esta piñata",
      imagen: "data:image/jpeg;base64,AAAA",
      audio: "data:audio/webm;base64,BBBB",
    });
    expect(chat.mensajes.value).toHaveLength(2);
    expect(chat.mensajes.value[1].transcripcionAudio).toBe(
      "Piñata de estrella con papel metálico dorado.",
    );
    expect(chat.borrador.value?.producto.nombre).toBe("Piñata estrella dorada");

    const ok2 = await chat.enviarTurno({ texto: "Sube el margen a 120%" });
    expect(ok2).toBe(true);
    expect(generarSpy).toHaveBeenCalledTimes(2);
    expect(generarSpy.mock.calls[1][0].borrador_actual?.producto.nombre).toBe(
      "Piñata estrella dorada",
    );
    expect(generarSpy.mock.calls[1][0].historial).toHaveLength(2);
  });

  it("recalcula costeo vivo al editar componentes y confirma subiendo la imagen local de portada", async () => {
    vi.spyOn(catalogadorService, "generarBorrador").mockResolvedValue(borradorMock);

    const resultadoBackend: ResultadoConfirmacionCatalogacionDto = {
      producto_id: 301,
      producto_nombre: "Piñata estrella dorada",
      componentes_creados: 1,
      componentes_reutilizados: 1,
      total_componentes: 2,
      imagen_registrada: false,
    };
    const confirmarSpy = vi
      .spyOn(catalogadorService, "confirmarBorrador")
      .mockResolvedValue(resultadoBackend);

    const uploadSpy = vi
      .spyOn(ProductApi.prototype, "updateProductWithImages")
      .mockResolvedValue({ id: 301 } as never);

    const chat = useCatalogadorChat();
    const archivoImagen = new File(["img"], "portada.jpg", { type: "image/jpeg" });

    await chat.enviarTurno({
      texto: "Catalogar piñata",
      imagenDataUri: "data:image/jpeg;base64,AAAA",
      imagenFile: archivoImagen,
    });

    chat.actualizarComponente(0, "costo_unitario_estimado", 25);
    expect(chat.resumenCosteoVivo.value?.costo_total_estimado).toBe(140);
    expect(chat.resumenCosteoVivo.value?.precio_sugerido).toBe(280);

    chat.aplicarPrecioSugerido();
    expect(chat.borrador.value?.producto.precio_base_sugerido).toBe(280);

    const confirmado = await chat.confirmarCatalogacion();
    expect(confirmarSpy).toHaveBeenCalledTimes(1);
    expect(uploadSpy).toHaveBeenCalledTimes(1);
    expect(uploadSpy.mock.calls[0][0]).toBe(301);
    expect(confirmado?.producto_id).toBe(301);
    expect(confirmado?.imagen_registrada).toBe(true);
  });

  it("bloquea la confirmación cuando falta el nombre del producto", async () => {
    vi.spyOn(catalogadorService, "generarBorrador").mockResolvedValue(borradorMock);
    const confirmarSpy = vi.spyOn(catalogadorService, "confirmarBorrador");

    const chat = useCatalogadorChat();
    await chat.enviarTurno({ texto: "Catalogar piñata" });

    chat.actualizarProducto("nombre", "   ");
    const res = await chat.confirmarCatalogacion();

    expect(res).toBeNull();
    expect(confirmarSpy).not.toHaveBeenCalled();
    expect(chat.errorConfirmacion.value).toContain("nombre del producto es obligatorio");
    expect(chat.erroresCampos.value["producto.nombre"]).toContain("nombre del producto");

    chat.actualizarProducto("nombre", "Piñata corregida");
    expect(chat.erroresCampos.value["producto.nombre"]).toBeUndefined();
  });

  it("revierte el mensaje optimista si falla la API y permite reintentar sin perder el turno", async () => {
    const generarSpy = vi
      .spyOn(catalogadorService, "generarBorrador")
      .mockRejectedValueOnce(new Error("Error temporal"))
      .mockResolvedValueOnce(borradorMock);

    const chat = useCatalogadorChat();
    const okFallo = await chat.enviarTurno({ texto: "Taza sublimada con caja" });

    expect(okFallo).toBe(false);
    expect(chat.mensajes.value).toHaveLength(0);
    expect(chat.envioExitosoTick.value).toBe(0);
    expect(chat.puedeReintentar.value).toBe(true);
    expect(chat.error.value).toContain("Error temporal");

    const okReintento = await chat.reintentarUltimoTurno();
    expect(okReintento).toBe(true);
    expect(generarSpy).toHaveBeenCalledTimes(2);
    expect(chat.envioExitosoTick.value).toBe(1);
    expect(chat.puedeReintentar.value).toBe(false);
    expect(chat.borrador.value?.producto.nombre).toBe("Piñata estrella dorada");
  });

  it("permite deshacer el último refinamiento del agente sin perder ediciones manuales", async () => {
    const borradorRefinado: BorradorCatalogacionDto = {
      ...borradorMock,
      producto: { ...borradorMock.producto, nombre: "Nombre sobrescrito por IA" },
    };

    vi.spyOn(catalogadorService, "generarBorrador")
      .mockResolvedValueOnce(borradorMock)
      .mockResolvedValueOnce(borradorRefinado);

    const chat = useCatalogadorChat();
    await chat.enviarTurno({ texto: "Piñata inicial" });
    chat.actualizarProducto("nombre", "Piñata ajustada a mano");

    expect(chat.puedeDeshacerRefinamiento.value).toBe(false);

    await chat.enviarTurno({ texto: "Agrega listón" });
    expect(chat.borrador.value?.producto.nombre).toBe("Nombre sobrescrito por IA");
    expect(chat.puedeDeshacerRefinamiento.value).toBe(true);

    chat.deshacerUltimoRefinamiento();
    expect(chat.borrador.value?.producto.nombre).toBe("Piñata ajustada a mano");
    expect(chat.puedeDeshacerRefinamiento.value).toBe(false);
  });

  it("persiste advertencia en el estado si falla la subida de portada tras confirmar", async () => {
    vi.spyOn(catalogadorService, "generarBorrador").mockResolvedValue(borradorMock);
    vi.spyOn(catalogadorService, "confirmarBorrador").mockResolvedValue({
      producto_id: 405,
      producto_nombre: "Piñata estrella dorada",
      componentes_creados: 1,
      componentes_reutilizados: 1,
      total_componentes: 2,
      imagen_registrada: false,
    });
    vi.spyOn(ProductApi.prototype, "updateProductWithImages").mockResolvedValue(null as never);

    const chat = useCatalogadorChat();
    await chat.enviarTurno({ texto: "Piñata sin foto en chat" });
    const archivo = new File(["img"], "portada.jpg", { type: "image/jpeg" });
    chat.establecerImagenPortada(archivo, "data:image/jpeg;base64,AAAA");
    expect(chat.tieneImagenPortada.value).toBe(true);

    const resultado = await chat.confirmarCatalogacion();
    expect(resultado?.producto_id).toBe(405);
    expect(resultado?.imagen_registrada).toBe(false);
    expect(chat.advertenciaPortadaPostConfirmacion.value).toContain("no se pudo subir");
  });

  it("mantiene errores de componente ligados a _uid estable al eliminar y no filtra _uid a la API", async () => {
    const generarSpy = vi
      .spyOn(catalogadorService, "generarBorrador")
      .mockResolvedValue(borradorMock);

    const chat = useCatalogadorChat();
    await chat.enviarTurno({ texto: "Piñata con 2 componentes" });

    const uid0 = chat.borrador.value!.componentes[0]._uid;
    const uid1 = chat.borrador.value!.componentes[1]._uid;
    expect(uid0).toBeTruthy();
    expect(uid1).not.toBe(uid0);

    chat.actualizarComponente(0, "nombre", "   ");
    chat.actualizarComponente(1, "unidad_medida", "   ");
    await chat.confirmarCatalogacion();

    expect(chat.erroresCampos.value[`comp.${uid0}.nombre`]).toBeDefined();
    expect(chat.erroresCampos.value[`comp.${uid1}.unidad_medida`]).toBeDefined();

    chat.eliminarComponente(0);
    expect(chat.erroresCampos.value[`comp.${uid0}.nombre`]).toBeUndefined();
    expect(chat.erroresCampos.value[`comp.${uid1}.unidad_medida`]).toBeDefined();

    await chat.enviarTurno({ texto: "Refina unidad" });
    const enviado = generarSpy.mock.calls[1][0].borrador_actual;
    expect(enviado?.componentes[0]).not.toHaveProperty("_uid");
  });

  it("bloquea nuevos turnos tras confirmar hasta reiniciar la sesión", async () => {
    const generarSpy = vi
      .spyOn(catalogadorService, "generarBorrador")
      .mockResolvedValue(borradorMock);
    vi.spyOn(catalogadorService, "confirmarBorrador").mockResolvedValue({
      producto_id: 500,
      producto_nombre: "Piñata estrella dorada",
      componentes_creados: 1,
      componentes_reutilizados: 1,
      total_componentes: 2,
      imagen_registrada: false,
    });

    const chat = useCatalogadorChat();
    await chat.enviarTurno({ texto: "Catalogar piñata" });
    await chat.confirmarCatalogacion();

    const bloqueado = await chat.enviarTurno({ texto: "Otro cambio" });
    expect(bloqueado).toBe(false);
    expect(generarSpy).toHaveBeenCalledTimes(1);

    chat.reiniciarSesion();
    const trasReinicio = await chat.enviarTurno({ texto: "Nuevo producto" });
    expect(trasReinicio).toBe(true);
    expect(generarSpy).toHaveBeenCalledTimes(2);
  });
});
