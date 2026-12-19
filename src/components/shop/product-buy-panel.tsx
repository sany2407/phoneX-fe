"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  MinusIcon as Minus,
  PlusIcon as Plus,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { WishlistButton } from "@/components/shop/wishlist-button";
import { useCart } from "@/lib/stores/cart-store";
import { toast } from "sonner";
import type { ApiProduct } from "@/lib/api-types";
import { inStock as hasStock, priceView, primaryImage } from "@/lib/product-utils";
import { formatINR } from "@/lib/utils";

export function ProductBuyPanel({ product }: { product: ApiProduct }) {
  const router = useRouter();
  const add = useCart((s) => s.add);
  const [qty, setQty] = useState(1);

  const { price, original } = priceView(product);
  const available = hasStock(product);
  const model = product.deviceModel;
  const modelName = model
    ? `${model.brand?.name ?? ""} ${model.name}`.trim()
    : "";

  const addToCart = () => {
    if (price == null) return;
    add({
      key: `skin:${product.id}`,
      kind: "skin",
      title: product.name,
      subtitle: modelName,
      deviceId: product.deviceModelId,
      deviceName: modelName,
      unitPrice: price,
      qty,
      thumb: primaryImage(product),
      refId: product.id,
    });
    toast.success("Added to cart", {
      description: modelName ? `${product.name} · ${modelName}` : product.name,
    });
  };

  const buyNow = () => {
    addToCart();
    router.push("/checkout");
  };

  return (
    <div className="space-y-6">
      {/* Device fit */}
      <div className="rounded-xl border bg-muted/30 px-4 py-3">
        <p className="text-sm font-semibold">
          {modelName ? `Cut for ${modelName}` : "Universal cut"}
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
          <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          Precision cut{modelName ? ` for ${modelName}` : ""} — camera &amp;
          port cutouts included.
        </p>
      </div>

      <hr className="border-border" />

      {/* Qty + actions */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-lg border" role="group" aria-label="Quantity">
          <button
            type="button"
            aria-label="Decrease quantity"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            className="press grid size-11 place-items-center hover:bg-muted"
          >
            <Minus className="size-4" />
          </button>
          <span aria-live="polite" className="w-9 text-center text-sm font-semibold">{qty}</span>
          <button
            type="button"
            aria-label="Increase quantity"
            onClick={() => setQty((q) => Math.min(9, q + 1))}
            className="press grid size-11 place-items-center hover:bg-muted"
          >
            <Plus className="size-4" />
          </button>
        </div>
        {price != null && (
          <p className="ml-auto text-right">
            <span className="block text-price-point">{formatINR(price * qty)}</span>
            {original && (
              <s className="text-xs text-muted-foreground/70">{formatINR(original * qty)}</s>
            )}
          </p>
        )}
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-3 sm:grid-cols-2">
        <Button size="lg" className="h-12 text-base" onClick={addToCart} disabled={!available}>
          <ShoppingBag /> Add to Cart
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="h-12 text-base"
          onClick={buyNow}
          disabled={!available}
        >
          <Zap /> Buy Now
        </Button>
        <WishlistButton
          slug={product.slug}
          productId={product.id}
          name={product.name}
          className="col-span-full size-12 w-full justify-self-stretch sm:hidden"
        />
      </div>
      {!available && (
        <p className="text-sm text-destructive">Out of stock right now.</p>
      )}

      <ul className="space-y-2.5 text-sm text-muted-foreground">
        <li className="flex items-center gap-2">
          <Truck className="size-4 text-primary" aria-hidden="true" />
          Free shipping over ₹499 · dispatch in 24h
        </li>
        <li className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          {product.material && (
            <>
              <span className="capitalize">
                {product.material.replace("-", " ")}
              </span>
              &nbsp;—{" "}
            </>
          )}
          residue-free removal, 1-year warranty
        </li>
      </ul>
    </div>
  );
}
