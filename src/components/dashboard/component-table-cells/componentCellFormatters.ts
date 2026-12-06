import type { ComponenteDto } from "@/types/products/ComponenteDto";

export type ComponentTableRow = ComponenteDto & Record<string, unknown>;

const TIPO_LABELS: Record<string, string> = {
  MATERIAL: "Material",
  ELEMENTO_ELABORADO: "Elemento elaborado",
};

export const formatComponentTipo = (tipo: string | null | undefined): string => {
  if (!tipo) return "Sin tipo";
  const normalized = tipo.trim().toUpperCase();
  if (TIPO_LABELS[normalized]) {
    return TIPO_LABELS[normalized];
  }
  const readable = tipo.trim().replace(/_/g, " ").toLowerCase();
  return readable.charAt(0).toUpperCase() + readable.slice(1);
};

export const isComponentActive = (component: Pick<ComponenteDto, "activo">): boolean =>
  component.activo !== false;
