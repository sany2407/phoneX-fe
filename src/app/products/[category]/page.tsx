import { notFound, permanentRedirect } from "next/navigation";
import { productsService } from "@/lib/services/products.service";
import { productPath } from "@/lib/product-utils";

type Props = { params: Promise<{ category: string }> };

// Legacy flat product URLs (/products/<old-slug>) and any single-segment
// /products/<x> hit this route. Resolve the product (including its legacy
// slugs) and 301-redirect to the canonical /products/{category}/{slug} URL.
export const dynamic = "force-dynamic";

export default async function LegacyProductRedirect({ params }: Props) {
  const { category: legacySlug } = await params;
  let product;
  try {
    product = await productsService.getBySlug(legacySlug);
  } catch {
    notFound();
  }

  if (!product.categories?.[0]?.slug) notFound();
  permanentRedirect(productPath(product));
}
