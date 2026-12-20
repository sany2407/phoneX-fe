"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { cartService } from "@/lib/services/cart.service";
import { customSkinsService } from "@/lib/services/custom-skins.service";
import { tokenStore } from "@/lib/api-client";
import type { ApiCart, ApiCartItem } from "@/lib/api-types";
import { primaryImage } from "@/lib/product-utils";
import type { CartItem } from "@/lib/types";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface CartState {
  /** Server-cart items — populated when the user is signed in */
  items: CartItem[];
  /** "Save for later" list — always local */
  saved: CartItem[];
  /** True while any cart API call is in-flight */
  syncing: boolean;
  /** Last server error message, if any */
  error: string | null;

  // Mutations
  add: (item: Omit<CartItem, "qty"> & { qty?: number }) => Promise<void>;
  remove: (key: string) => Promise<void>;
  setQty: (key: string, qty: number) => Promise<void>;
  saveForLater: (key: string) => void;
  moveToCart: (key: string) => void;
  removeSaved: (key: string) => void;
  clear: () => Promise<void>;

  // Server-sync helpers
  syncFromServer: () => Promise<void>;
  syncToServer: () => Promise<void>;
  adoptServerItem: (item: ApiCartItem) => void;
  setItems: (items: CartItem[]) => void;
}

// ---------------------------------------------------------------------------
// Adapter: API cart item → frontend CartItem
// ---------------------------------------------------------------------------

function toCartItem(apiItem: ApiCartItem): CartItem | null {
  try {
    const product = apiItem.product;

    // Guard: if the backend didn't include product details, skip this item
    // rather than crashing the whole cart.
    if (!product) return null;

    const devModel = product.deviceModel;
    const modelName = devModel
      ? `${devModel.brand?.name ?? ""} ${devModel.name}`.trim()
      : "";
    const isCustom = Boolean(apiItem.isCustomSkin || apiItem.customImageUrl);

    return {
      key:        apiItem.id,
      kind:       isCustom ? "custom" : "skin",
      title:      isCustom ? product.name || "Custom skin" : product.name ?? "Skin",
      subtitle:   devModel?.name ?? (isCustom ? "Custom print" : ""),
      deviceId:   devModel?.id ?? product.deviceModelId ?? "",
      deviceName: modelName,
      unitPrice:  Number(product.price) || 0,
      qty:        apiItem.quantity,
      thumb:      isCustom
        ? apiItem.customImageUrl ?? primaryImage(product)
        : primaryImage(product),
      // Custom skins are added through /custom-skins/add-to-cart, never via
      // the regular product cart endpoint (their carrier product is hidden).
      refId:      isCustom ? undefined : apiItem.productId,
    };
  } catch {
    return null;
  }
}

function apiCartToItems(apiCart: ApiCart): CartItem[] {
  if (!apiCart?.items) return [];
  return apiCart.items.map(toCartItem).filter((i): i is CartItem => i !== null);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const isAuthenticated = () => Boolean(tokenStore.getAccess());

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      saved: [],
      syncing: false,
      error: null,

      // ----------------------------------------------------------------
      // Add — optimistic local update, then post to server.
      // The local item stays visible exactly as added (we never replace the
      // whole cart with the server response); once the server acknowledges,
      // we only adopt its cart-item id so quantity/remove calls hit the
      // right server row.
      // ----------------------------------------------------------------

      add: async (item) => {
        const { qty = 1, ...rest } = item;
        const localKey = rest.key;

        // 1. Optimistic update — always visible immediately
        set((s) => {
          const existing = s.items.find((i) => i.key === localKey);
          if (existing) {
            return {
              items: s.items.map((i) =>
                i.key === localKey ? { ...i, qty: i.qty + qty } : i
              ),
            };
          }
          return { items: [...s.items, { ...rest, qty }] };
        });

        // 2. If authenticated and this is a product-backed item, also push
        //    to the server cart.
        if (!isAuthenticated() || !item.refId || item.kind === "custom") return;

        try {
          const serverItem = await cartService.addItem({
            productId: item.refId,
            quantity: qty,
          });
          if (serverItem && typeof serverItem === "object" && serverItem.id) {
            set((s) => ({
              items: s.items.map((i) =>
                i.key === localKey
                  ? {
                      ...i,
                      key: serverItem.id,
                      qty: Number(serverItem.quantity) || i.qty,
                    }
                  : i
              ),
            }));
          }
          // Server cart is authoritative for checkout; local state stays as-is.
        } catch {
          // Non-fatal — local cart still shows the item, syncToServer
          // at checkout will retry.
        }
      },

      // ----------------------------------------------------------------
      // Remove
      // ----------------------------------------------------------------

      remove: async (key) => {
        const existing = get().items.find((i) => i.key === key);

        // Optimistic
        set((s) => ({ items: s.items.filter((i) => i.key !== key) }));

        if (!isAuthenticated()) return;

        try {
          // Custom items also live server-side under their cart-item id.
          if (existing || !key.startsWith("skin:")) {
            await cartService.removeItem(key);
          }
          // Don't replace local state with server response
        } catch {
          // Non-fatal
        }
      },

      // ----------------------------------------------------------------
      // Set quantity
      // ----------------------------------------------------------------

      setQty: async (key, qty) => {
        const clamped = Math.max(1, Math.min(9, qty));

        // Optimistic
        set((s) => ({
          items: s.items.map((i) =>
            i.key === key ? { ...i, qty: clamped } : i
          ),
        }));

        if (!isAuthenticated()) return;

        // Items still awaiting a server key can't be updated by id yet.
        if (key.startsWith("skin:") || key.startsWith("custom:")) return;

        try {
          await cartService.updateItem(key, { quantity: clamped });
          // Don't replace local state with server response
        } catch {
          // Non-fatal
        }
      },

      // ----------------------------------------------------------------
      // Save for later / move to cart — always local
      // ----------------------------------------------------------------

      saveForLater: (key) => {
        const item = get().items.find((i) => i.key === key);
        if (!item) return;
        set((s) => ({
          items: s.items.filter((i) => i.key !== key),
          saved: [item, ...s.saved.filter((i) => i.key !== key)],
        }));
      },

      moveToCart: (key) => {
        const item = get().saved.find((i) => i.key === key);
        if (!item) return;
        set((s) => ({
          saved: s.saved.filter((i) => i.key !== key),
          items: s.items.some((i) => i.key === key)
            ? s.items
            : [...s.items, item],
        }));
      },

      removeSaved: (key) =>
        set((s) => ({ saved: s.saved.filter((i) => i.key !== key) })),

      // ----------------------------------------------------------------
      // Clear entire cart
      // ----------------------------------------------------------------

      clear: async () => {
        set({ items: [] });

        if (!isAuthenticated()) return;

        set({ syncing: true, error: null });
        try {
          await cartService.clear();
          set({ syncing: false });
        } catch (err) {
          set({
            syncing: false,
            error: err instanceof Error ? err.message : "Failed to clear cart",
          });
        }
      },

      // ----------------------------------------------------------------
      // Full sync from server (call on page load / after login)
      // ----------------------------------------------------------------

      syncFromServer: async () => {
        if (!isAuthenticated()) return;

        set({ syncing: true, error: null });
        try {
          const cart = await cartService.get();
          set({ items: apiCartToItems(cart), syncing: false });
        } catch {
          // Non-fatal — keep local items
          set({ syncing: false });
        }
      },

      /**
       * Reconcile the server-side cart with what the shopper actually sees
       * locally, then refresh from the server. Called right before checkout.
       *
       * The local cart is the source of truth for *what* is being bought:
       *   - local product-backed items get added / quantity-updated on the server
       *   - server rows the shopper no longer sees locally are deleted, so
       *     checkout cannot charge for leftovers (e.g. an item removed while
       *     the delete request failed or a cart left over from another session).
       *
       * Errors propagate — checkout must not proceed against a stale server
       * cart when the two cannot be reconciled.
       */
      syncToServer: async () => {
        if (!isAuthenticated()) return;

        set({ syncing: true, error: null });
        try {
          const localItems = get().items;
          const serverCart = await cartService.get();
          const serverItems = serverCart.items ?? [];

          const matchedServerIds = new Set<string>();

          for (const item of localItems) {
            if (item.kind === "custom" || !item.refId) {
              // Custom skins are created server-side and keyed by the server
              // cart-item id. Keep a matching row, or push a locally-added
              // custom design (saved-design "Add to cart") if its artwork is
              // a hosted URL the backend can price.
              if (serverItems.some((s) => s.id === item.key)) {
                matchedServerIds.add(item.key);
                continue;
              }
              if (
                item.kind === "custom" &&
                item.deviceId &&
                item.thumb &&
                /^https?:\/\//i.test(item.thumb)
              ) {
                const qty = Math.max(1, Math.min(9, item.qty));
                const created = await customSkinsService.addToCart({
                  deviceModelId: item.deviceId,
                  customImageUrl: item.thumb,
                  quantity: qty,
                });
                if (created?.id) matchedServerIds.add(created.id);
                continue;
              }
              throw new Error(
                "A custom skin in your cart couldn't be prepared for checkout. Please re-add it from the Studio."
              );
            }

            // Product-backed item: find its row by id first (items that were
            // already acknowledged), then by productId (items still carrying
            // a local `skin:<productId>` key, or whose row id changed).
            let row = serverItems.find((s) => s.id === item.key && !s.isCustomSkin);
            if (!row) {
              row = serverItems.find(
                (s) => s.productId === item.refId && !s.isCustomSkin
              );
            }

            const qty = Math.max(1, Math.min(9, item.qty));
            if (row) {
              matchedServerIds.add(row.id);
              if (row.quantity !== qty) {
                await cartService.updateItem(row.id, { quantity: qty });
              }
            } else {
              const created = await cartService.addItem({
                productId: item.refId,
                quantity: qty,
              });
              if (created?.id) matchedServerIds.add(created.id);
            }
          }

          // Drop server rows that are not part of the visible cart.
          for (const row of serverItems) {
            if (!matchedServerIds.has(row.id)) {
              await cartService.removeItem(row.id);
            }
          }

          // Refresh local state from the authoritative server cart.
          const fresh = await cartService.get();
          set({
            items: apiCartToItems(fresh),
            syncing: false,
            error: null,
          });
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : "Could not sync your cart. Please try again.";
          set({ syncing: false, error: message });
          throw err instanceof Error ? err : new Error(message);
        }
      },

      adoptServerItem: (apiItem) => {
        const mapped = toCartItem(apiItem);
        if (!mapped) return;
        set((s) => ({
          items: s.items.some((i) => i.key === mapped.key)
            ? s.items.map((i) => (i.key === mapped.key ? mapped : i))
            : [...s.items, mapped],
        }));
      },

      setItems: (items) => set({ items }),
    }),
    { name: "phonex-cart-v1" }
  )
);

// ---------------------------------------------------------------------------
// Pure totals helper (unchanged API — used by checkout page)
// ---------------------------------------------------------------------------

export const GST_RATE = 0.18;
export const FREE_SHIPPING_THRESHOLD = 499;
export const SHIPPING_FEE = 49;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Mirrors the backend `orders.service.checkout` pricing so the amount shown
 * at cart/checkout is exactly the amount Razorpay asks for:
 *   discounted = subtotal - discount
 *   shipping   = 0 when discounted >= ₹499, else ₹49
 *   tax        = 18% GST on discounted subtotal
 *   total      = discounted + shipping + tax
 */
export function cartTotals(items: CartItem[], discount = 0) {
  const subtotal = round2(
    items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0)
  );
  const count = items.reduce((sum, i) => sum + i.qty, 0);
  const appliedDiscount = Math.min(Math.max(0, discount), subtotal);
  const discountedSubtotal = round2(subtotal - appliedDiscount);
  const shipping =
    discountedSubtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  const tax = round2(discountedSubtotal * GST_RATE);
  const total = round2(discountedSubtotal + shipping + tax);
  return {
    subtotal,
    discount: appliedDiscount,
    discountedSubtotal,
    count,
    shipping,
    tax,
    total,
  };
}
