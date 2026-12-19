import { api } from "@/lib/api-client";
import type { ApiWishlist } from "@/lib/api-types";

export const wishlistService = {
  /** GET /wishlist */
  get(): Promise<ApiWishlist> {
    return api.get<ApiWishlist>("/wishlist");
  },

  /** POST /wishlist/:productId */
  add(productId: string): Promise<void> {
    return api.post<void>(`/wishlist/${encodeURIComponent(productId)}`);
  },

  /** DELETE /wishlist/:productId */
  remove(productId: string): Promise<void> {
    return api.delete<void>(`/wishlist/${encodeURIComponent(productId)}`);
  },
};
