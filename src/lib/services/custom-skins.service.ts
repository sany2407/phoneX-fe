/**
 * Custom skins service.
 *
 * Covers both customer and admin flows:
 *
 * Customer:
 *   GET  /custom-skins/available-models   — phones with custom skin pricing
 *   POST /custom-skins/upload             — upload artwork → Cloudinary URL
 *   POST /custom-skins/add-to-cart        — add custom skin to cart
 *
 * Admin:
 *   POST /admin/custom-skins/prices/bulk  — bulk-set pricing for many models
 *   GET  /admin/custom-skins/orders       — orders containing custom skins
 */

import { api, tokenStore } from "@/lib/api-client";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

// ─── types ────────────────────────────────────────────────────────────────────

export interface CustomSkinModel {
  id: string;
  name: string;
  slug: string;
  type: string;
  brand: { id: string; name: string; slug: string };
  customSkinPrice: number;
  customSkinComparePrice?: number | null;
}

export interface CustomSkinUploadResponse {
  url: string;
  publicId?: string;
}

export interface AddCustomSkinToCartPayload {
  deviceModelId: string;
  customImageUrl: string;
  quantity?: number;
}

export interface AddCustomSkinToCartResponse {
  success: boolean;
  message?: string;
  cartItem?: {
    id: string;
    deviceModelId: string;
    customImageUrl: string;
    quantity: number;
    price: number;
  };
}

export interface BulkSetPricePayload {
  deviceModelIds: string[];
  price: number;
  comparePrice?: number;
}

export interface CustomSkinOrder {
  id: string;
  orderNumber?: string;
  status: string;
  createdAt: string;
  total: number;
  customer?: { id: string; name: string; email: string };
  items: {
    id: string;
    deviceModelId?: string;
    deviceModel?: { id: string; name: string; brand?: { name: string } };
    customImageUrl?: string;
    quantity: number;
    price: number;
    isCustomSkin: boolean;
  }[];
}

// ─── service ─────────────────────────────────────────────────────────────────

export const customSkinsService = {

  // ── Customer ───────────────────────────────────────────────────────────────

  /** GET /custom-skins/available-models */
  getAvailableModels(): Promise<CustomSkinModel[]> {
    return api.get<CustomSkinModel[]>("/custom-skins/available-models", {
      public: true,
    });
  },

  /**
   * POST /custom-skins/upload — multipart/form-data, field: "image"
   * Uses raw fetch (not api helper) so we can send FormData.
   */
  async uploadImage(file: File): Promise<CustomSkinUploadResponse> {
    const form = new FormData();
    form.append("image", file);

    const res = await fetch(`${BASE_URL}/custom-skins/upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenStore.getAccess() ?? ""}`,
      },
      body: form,
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(
        (json.message as string) || `Upload failed (${res.status})`
      );
    }

    const url: string = json.data?.url ?? json.url;
    if (!url) throw new Error("Upload succeeded but no URL was returned.");
    return { url, publicId: json.data?.publicId ?? json.publicId };
  },

  /** POST /custom-skins/add-to-cart */
  addToCart(
    payload: AddCustomSkinToCartPayload
  ): Promise<AddCustomSkinToCartResponse> {
    return api.post<AddCustomSkinToCartResponse>(
      "/custom-skins/add-to-cart",
      payload
    );
  },

  // ── Admin ──────────────────────────────────────────────────────────────────

  /** POST /admin/custom-skins/prices/bulk */
  bulkSetPrices(payload: BulkSetPricePayload): Promise<{ updated: number }> {
    return api.post<{ updated: number }>(
      "/admin/custom-skins/prices/bulk",
      payload
    );
  },

  /** GET /admin/custom-skins/orders */
  getCustomOrders(): Promise<CustomSkinOrder[]> {
    return api.get<CustomSkinOrder[]>("/admin/custom-skins/orders");
  },
};
