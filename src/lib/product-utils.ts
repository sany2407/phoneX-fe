import type { ApiProduct } from "@/lib/api-types";

/**
 * Primary category for a product. The backend orders categories by name, so
 * categories[0] is stable and matches the canonical URL segment.
 */
export function primaryCategory<T extends { slug: string }>(p: {
  categories?: T[];
}): T | undefined {
  return p.categories?.[0];
}

/**
 * Canonical storefront path for a product: `/products/{category}/{slug}`.
 * Falls back to `/products/{slug}` only when a product has no category.
 */
export function productPath(p: {
  slug: string;
  categories?: { slug: string }[];
}): string {
  const categorySlug = p.categories?.[0]?.slug;
  return categorySlug
    ? `/products/${categorySlug}/${p.slug}`
    : `/products/${p.slug}`;
}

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
