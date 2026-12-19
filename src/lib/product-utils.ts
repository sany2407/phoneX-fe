import type { ApiProduct } from "@/lib/api-types";

/** Stock that can actually be bought (total minus reserved units). */
export function availableStock(
  p: Pick<ApiProduct, "stock" | "reservedStock">
): number {
  const stock = Number(p.stock) || 0;
  const reserved = Number(p.reservedStock) || 0;
  return Math.max(0, stock - reserved);
}

/** True when at least one unit is available to buy. */
export function inStock(p: Pick<ApiProduct, "stock" | "reservedStock">): boolean {
  return availableStock(p) > 0;
}

export interface PriceView {
  price: number | null;
  original?: number;
  discountPct?: number;
}

/** Price + compare-at + discount % for a product. */
export function priceView(
  p: Pick<ApiProduct, "price" | "comparePrice">
): PriceView {
  const price = Number(p.price);
  if (!Number.isFinite(price)) return { price: null };
  const compare = p.comparePrice != null ? Number(p.comparePrice) : NaN;
  if (Number.isFinite(compare) && compare > price) {
    return {
      price,
      original: compare,
      discountPct: Math.round((1 - price / compare) * 100),
    };
  }
  return { price };
}

/** Minimal shape needed to pick a listing image (storefront or admin row). */
export interface ImageSource {
  images?: string[] | null;
}

/** First non-empty product image, if any. */
export function primaryImage(p: ImageSource): string | undefined {
  return (p.images ?? []).find((url) => Boolean(url));
}
