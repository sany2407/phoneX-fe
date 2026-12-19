/**
 * Custom skins service.
 *
 * Covers both customer and admin flows:
 *
 * Customer:
 *   GET  /custom-skins/available-models   — device models with custom skin pricing
 *   POST /custom-skins/upload             — upload artwork → Cloudinary URL
 *   POST /custom-skins/add-to-cart        — add custom skin to cart
 *
 * Admin:
 *   POST /admin/custom-skins/prices/bulk  — bulk-set pricing for many models
 *   GET  /admin/custom-skins/orders       — orders containing custom skins
 */

import { api, apiList, apiUploadForm } from "@/lib/api-client";
import type {
  ApiBrand,
  ApiCartItem,
  ApiDeviceModel,
  ApiDeviceType,
} from "@/lib/api-types";

// ─── types ────────────────────────────────────────────────────────────────────

/** A `CustomSkinPrice` row with its device model populated. */
export interface CustomSkinModel {
  id: string;
  deviceModelId: string;
  price: number | string;
  comparePrice?: number | string | null;
  isActive: boolean;
  deviceModel: ApiDeviceModel & {
    brand?: ApiBrand;
    deviceType?: ApiDeviceType | null;
  };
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

/** `POST /custom-skins/add-to-cart` returns the created cart item. */
export type AddCustomSkinToCartResponse = ApiCartItem;

export interface BulkSetPricePayload {
  deviceModelIds: string[];
  price: number;
  comparePrice?: number;
}

/** Order row returned by `GET /admin/custom-skins/orders` (via apiList). */
export interface CustomSkinOrderItem {
  id: string;
  productId: string;
  quantity: number;
  unitPrice: number | string;
  totalPrice: number | string;
  customImageUrl?: string | null;
  isCustomSkin: boolean;
  product?: {
    id: string;
    name: string;
    slug: string;
    images?: string[];
    deviceModel?: {
      id: string;
      name: string;
      brand?: { id: string; name: string; slug?: string } | null;
      deviceType?: { id: string; name: string; slug: string } | null;
    } | null;
    categories?: { id: string; name: string; slug: string }[];
  } | null;
}

export interface CustomSkinOrder {
  id: string;
  orderNumber?: string | null;
  status: string;
  createdAt: string;
  total: number | string;
  subtotal?: number | string;
  discount?: number | string;
  shipping?: number | string;
  tax?: number | string;
  userId?: string;
  user?: { id: string; name: string | null; email: string } | null;
  items: CustomSkinOrderItem[];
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
   * Uses the shared multipart client so an expired access token is refreshed
   * and the upload retried once.
   */
  async uploadImage(file: File): Promise<CustomSkinUploadResponse> {
    const form = new FormData();
    form.append("image", file);

    const data = await apiUploadForm<{ url?: string; publicId?: string }>(
      "/custom-skins/upload",
      form
    );

    const url = data?.url;
    if (!url) throw new Error("Upload succeeded but no URL was returned.");
    return { url, publicId: data?.publicId };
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
  bulkSetPrices(payload: BulkSetPricePayload): Promise<CustomSkinModel[]> {
    return api.post<CustomSkinModel[]>(
      "/admin/custom-skins/prices/bulk",
      payload
    );
  },

  /** GET /admin/custom-skins/orders — `{ data: orders[], pagination }` */
  async getCustomOrders(): Promise<CustomSkinOrder[]> {
    const res = await apiList<CustomSkinOrder>("/admin/custom-skins/orders");
    return res.items;
  },
};
