import { describe, expect, it } from "vitest";
import {
  calcularResumenCosteoLocal,
  evaluarRequiereAnticipoLocal,
  formatearDuracionSegundos,
  formatearMinutos,
} from "@/utils/catalogadorCosteo";
import type { ComponenteBorradorDto } from "@/types/catalogador/catalogadorDto";

describe("catalogadorCosteo", () => {
  const componentesBase: ComponenteBorradorDto[] = [
    {
      componente_existente_id: 4,
      tipo: "MATERIAL",
      nombre: "Papel crepé",
      unidad_medida: "pliego",
      cantidad: 5,
      costo_unitario_estimado: 12,
      requiere_pedido_previo: false,
      tipo_tiempo: "OBTENCION_PROVEEDOR",
      minutos_estimados: 15,
    },
    {
      componente_existente_id: null,
      tipo: "ELEMENTO_ELABORADO",
      nombre: "Armado manual",
      unidad_medida: "servicio",
      cantidad: 1,
      costo_unitario_estimado: 40,
      requiere_pedido_previo: false,
      tipo_tiempo: "ELABORACION_MANUAL",
      minutos_estimados: 90,
    },
  ];

  it("calcula costo total, minutos totales y precio sugerido con margen explícito", () => {
    const resumen = calcularResumenCosteoLocal(componentesBase, 50);

    expect(resumen.costo_total_estimado).toBe(100);
    expect(resumen.minutos_totales_estimados).toBe(105);
    expect(resumen.margen_aplicado_porcentaje).toBe(50);
    expect(resumen.precio_sugerido).toBe(150);
    expect(resumen.advertencias).toEqual([]);
  });

  it("usa margen 100% por defecto cuando el margen es nulo y advierte componentes en 0", () => {
    const conCero: ComponenteBorradorDto[] = [
      ...componentesBase,
      {
        componente_existente_id: null,
        tipo: "MATERIAL",
        nombre: "Pegamento",
        unidad_medida: "ml",
        cantidad: 2,
        costo_unitario_estimado: 0,
        requiere_pedido_previo: false,
      },
    ];

    const resumen = calcularResumenCosteoLocal(conCero, null);

    expect(resumen.margen_aplicado_porcentaje).toBe(100);
    expect(resumen.precio_sugerido).toBe(200);
    expect(resumen.advertencias).toContain(
      'El componente "Pegamento" tiene costo unitario 0; verifícalo antes de confirmar.',
    );
  });

  it("evalúa correctamente los umbrales de anticipo y formatea tiempos", () => {
    expect(evaluarRequiereAnticipoLocal(95, 120)).toBe(false);
    expect(evaluarRequiereAnticipoLocal(120, 60)).toBe(true);
    expect(evaluarRequiereAnticipoLocal(80, 260)).toBe(true);
    expect(formatearDuracionSegundos(65)).toBe("01:05");
    expect(formatearMinutos(45)).toBe("45 min");
    expect(formatearMinutos(120)).toBe("2 h");
    expect(formatearMinutos(150)).toBe("2 h 30 min");
  });
});
