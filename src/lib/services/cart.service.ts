"use client";

import { api } from "@/lib/api-client";
import type { ApiCart, ApiCartItem } from "@/lib/api-types";

export const cartService = {
  /** GET /cart */
  get(): Promise<ApiCart> {
    return api.get<ApiCart>("/cart");
  },

  /** POST /cart/items — returns the created/updated cart item */
  addItem(payload: AddToCartPayload): Promise<ApiCartItem> {
    return api.post<ApiCartItem>("/cart/items", payload);
  },

  /** PUT /cart/items/:itemId */
  updateItem(itemId: string, payload: UpdateCartItemPayload): Promise<ApiCartItem> {
    return api.put<ApiCartItem>(`/cart/items/${itemId}`, payload);
  },

  /** DELETE /cart/items/:itemId */
  removeItem(itemId: string): Promise<void> {
    return api.delete<void>(`/cart/items/${itemId}`);
  },

  /** DELETE /cart */
  clear(): Promise<void> {
    return api.delete<void>("/cart");
  },
};

import type { AddToCartPayload, UpdateCartItemPayload } from "@/lib/api-types";
