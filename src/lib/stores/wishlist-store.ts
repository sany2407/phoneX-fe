"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { wishlistService } from "@/lib/services/wishlist.service";
import { productsService } from "@/lib/services/products.service";
import { tokenStore } from "@/lib/api-client";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface WishlistState {
  /**
   * Saved product slugs — the display key everywhere (guest + signed-in).
   * When signed in, the server wishlist is product-id backed and synced into
   * the same slug list so guest and account views behave identically.
   */
  slugs: string[];
  /** slug → productId, learned from call sites / server sync. */
  productIds: Record<string, string>;

  // Mutations
  toggle: (slug: string, productId?: string) => Promise<void>;
  remove: (slug: string, productId?: string) => Promise<void>;
  has: (slug: string) => boolean;

  // Server-sync
  syncFromServer: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const isAuthenticated = () => Boolean(tokenStore.getAccess());

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useWishlist = create<WishlistState>()(
  persist(
    (set, get) => ({
      slugs: [],
      productIds: {},

      // ----------------------------------------------------------------
      // Toggle — add if absent, remove if present
      // ----------------------------------------------------------------

      toggle: async (slug, productId) => {
        const already = get().slugs.includes(slug);
        const knownId: string | undefined = productId ?? get().productIds[slug];

        // Optimistic update
        set((s) => ({
          slugs: already
            ? s.slugs.filter((x) => x !== slug)
            : [slug, ...s.slugs],
          productIds: productId
            ? { ...s.productIds, [slug]: productId }
            : s.productIds,
        }));

        if (!isAuthenticated()) return;

        // Resolve the server-side product id (the wishlist API is id-based).
        let id: string | undefined = knownId;
        if (!id) {
          try {
            const product = await productsService.getBySlug(slug);
            const resolved = product.id;
            id = resolved;
            set((s) => ({
              productIds: { ...s.productIds, [slug]: resolved },
            }));
          } catch {
            id = undefined;
          }
        }

        try {
          if (!id) throw new Error("Product not found");
          if (already) {
            await wishlistService.remove(id);
          } else {
            await wishlistService.add(id);
          }
        } catch {
          // Revert on failure
          set((s) => ({
            slugs: already
              ? s.slugs.includes(slug)
                ? s.slugs
                : [slug, ...s.slugs]
              : s.slugs.filter((x) => x !== slug),
          }));
        }
      },

      // ----------------------------------------------------------------
      // Remove
      // ----------------------------------------------------------------

      remove: async (slug, productId) => {
        const knownId: string | undefined = productId ?? get().productIds[slug];
        set((s) => ({ slugs: s.slugs.filter((x) => x !== slug) }));

        if (!isAuthenticated()) return;

        try {
          let id: string | undefined = knownId;
          if (!id) {
            const product = await productsService.getBySlug(slug);
            id = product.id;
          }
          await wishlistService.remove(id);
        } catch {
          // Best-effort — local state already updated
        }
      },

      has: (slug) => get().slugs.includes(slug),

      // ----------------------------------------------------------------
      // Full sync from server (call after login)
      // ----------------------------------------------------------------

      syncFromServer: async () => {
        if (!isAuthenticated()) return;
        try {
          const wishlist = await wishlistService.get();
          const items = wishlist.items ?? [];
          const ids: Record<string, string> = {};
          const serverSlugs: string[] = [];
          for (const item of items) {
            const slug = item.product?.slug;
            if (!slug) continue;
            if (!serverSlugs.includes(slug)) serverSlugs.push(slug);
            if (item.productId) ids[slug] = item.productId;
          }
          set({ slugs: serverSlugs, productIds: ids });
        } catch {
          // Non-fatal — keep local slugs
        }
      },
    }),
    { name: "phonex-wishlist-v1" }
  )
);
