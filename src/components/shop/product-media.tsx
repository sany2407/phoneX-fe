"use client";

/**
 * Product media — the design's own images (product-level, one design = one
 * phone). The device model the design is cut for lives on the product itself.
 */

import { ProductGallery } from "@/components/shop/product-gallery";
import type { ApiProduct } from "@/lib/api-types";

export function ProductMedia({ product }: { product: ApiProduct }) {
  const images = (product.images ?? []).filter(Boolean);

  return (
    <div>
      <ProductGallery key={product.id} images={images} name={product.name} />
    </div>
  );
}
