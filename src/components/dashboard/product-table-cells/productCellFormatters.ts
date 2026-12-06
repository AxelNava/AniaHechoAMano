import defaultProductImage from "@/assets/images/default-product.jpg";
import { resolveProductBinaryUrl, resolveProductImageUrl } from "@/services/products/productApi";
import type { ProductDto } from "@/types/products/ProductDto";

export type ProductTableRow = ProductDto & {
  categoriaNombre?: string;
  [key: string]: unknown;
};

const currencyFormatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatProductPrice(price: number): string {
  if (!Number.isFinite(price)) {
    return "$0.00";
  }
  return currencyFormatter.format(price);
}

export function resolveProductThumbnail(product: ProductDto): string {
  const images = product.imagenes;
  if (!images || images.length === 0) {
    return defaultProductImage;
  }

  const cover = images.find((img) => img.es_portada) ?? images[0];
  if (!cover) {
    return defaultProductImage;
  }

  if (cover.binario_url) {
    return resolveProductBinaryUrl(cover.binario_url);
  }

  if (cover.url) {
    return resolveProductImageUrl(cover.url);
  }

  return defaultProductImage;
}

export const DEFAULT_PRODUCT_THUMBNAIL = defaultProductImage;
