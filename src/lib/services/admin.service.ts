import { api, apiList, tokenStore } from "@/lib/api-client";
import type {
  ApiOrder,
  ApiOrderStatus,
  ApiProduct,
  ApiBrand,
  ApiDeviceModel,
  ApiDeviceType,
  ApiCategory,
  ApiCoupon,
  ApiReview,
  DashboardStats,
  OrderStatusBreakdown,
  TopProduct,
  SalesDataPoint,
  CustomerSignupDataPoint,
  InventoryItem,
  UpdateInventoryPayload,
  AdminUserListItem,
  AdminUserDetail,
  PaginatedResponse,
} from "@/lib/api-types";

// ---------------------------------------------------------------------------
// Storefront cache invalidation
// ---------------------------------------------------------------------------

/**
 * Ask the Next.js server to drop its ISR cache for storefront pages after a
 * catalogue mutation, so an admin edit (new product, model, brand, category,
 * stock…) is visible on the public site on the very next request instead of
 * waiting out the 5–10 minute revalidate window.
 *
 * Best-effort: a failure here must never fail the admin action itself.
 */
async function refreshStorefront(): Promise<void> {
  if (typeof window === "undefined") return;
  const token = tokenStore.getAccess();
  if (!token) return;
  try {
    await fetch("/api/revalidate", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // ignore — cached pages still expire on their normal schedule
  }
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

export interface CreateProductPayload {
  name: string;
  description?: string;
  /** The single device model this design is cut for. */
  deviceModelId: string;
  /** At least one design category (many-to-many). */
  categoryIds: string[];
  sku: string;
  price: number;
  comparePrice?: number | null;
  stock?: number;
  reservedStock?: number;
  material?: string;
  finish?: string;
  tags?: string[];
  isNew?: boolean;
  isFeatured?: boolean;
  images?: string[];
  isActive?: boolean;
}

export type UpdateProductPayload = Partial<CreateProductPayload>;

export interface AddProductImagesPayload {
  images: string[];
}

// ---------------------------------------------------------------------------
// Brands
// ---------------------------------------------------------------------------

export interface CreateBrandPayload {
  name: string;
  /** Optional custom slug — generated from the name when omitted. */
  slug?: string;
  /** Cloudinary URL from POST /upload/single?folder=brands. `null` clears it. */
  logoUrl?: string | null;
}

export type UpdateBrandPayload = Partial<CreateBrandPayload>;

// ---------------------------------------------------------------------------
// Models
// ---------------------------------------------------------------------------

export interface CreateDeviceModelPayload {
  brandId: string;
  deviceTypeId: string;
  name: string;
  /** Cloudinary URL from POST /upload/single?folder=models. `null` clears it. */
  imageUrl?: string | null;
}

export interface UpdateDeviceModelPayload {
  name?: string;
  deviceTypeId?: string;
  imageUrl?: string | null;
  isActive?: boolean;
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export interface CreateCategoryPayload {
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
}

export interface UpdateCategoryPayload {
  name?: string;
  slug?: string;
  description?: string;
  imageUrl?: string;
  isActive?: boolean;
}

// ---------------------------------------------------------------------------
// Coupons
// ---------------------------------------------------------------------------

export interface CreateCouponPayload {
  code: string;
  discountType: "PERCENTAGE" | "FLAT" | "FREE_SHIPPING";
  discountValue: number;
  minOrderValue?: number | null;
  maxDiscount?: number | null;
  validFrom: string;       // ISO datetime string
  validUntil: string;      // ISO datetime string
  usageLimit?: number | null;
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export interface UpdateUserStatusPayload {
  isActive: boolean;
}

export interface UpdateUserRolePayload {
  role: "CUSTOMER" | "ADMIN" | "SUPER_ADMIN";
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export const adminService = {

  // ── Dashboard ──────────────────────────────────────────────────────────────

  /** GET /admin/dashboard */
  getDashboard(): Promise<DashboardStats> {
    return api.get<DashboardStats>("/admin/dashboard");
  },

  // ── Analytics ──────────────────────────────────────────────────────────────

  /** GET /admin/analytics/orders */
  getOrderAnalytics(): Promise<OrderStatusBreakdown[]> {
    return api.get<OrderStatusBreakdown[]>("/admin/analytics/orders");
  },

  /** GET /admin/analytics/products */
  getTopProducts(params?: { limit?: number }): Promise<TopProduct[]> {
    const qs = new URLSearchParams();
    if (params?.limit) qs.set("limit", String(params.limit));
    const q = qs.toString() ? `?${qs}` : "";
    return api.get<TopProduct[]>(`/admin/analytics/products${q}`);
  },

  /** GET /admin/analytics/sales */
  getSalesAnalytics(params?: { from?: string; to?: string }): Promise<SalesDataPoint[]> {
    const qs = new URLSearchParams();
    if (params?.from) qs.set("from", params.from);
    if (params?.to)   qs.set("to",   params.to);
    const q = qs.toString() ? `?${qs}` : "";
    return api.get<SalesDataPoint[]>(`/admin/analytics/sales${q}`);
  },

  /** GET /admin/analytics/customers */
  getCustomerAnalytics(params?: { from?: string; to?: string }): Promise<CustomerSignupDataPoint[]> {
    const qs = new URLSearchParams();
    if (params?.from) qs.set("from", params.from);
    if (params?.to)   qs.set("to",   params.to);
    const q = qs.toString() ? `?${qs}` : "";
    return api.get<CustomerSignupDataPoint[]>(`/admin/analytics/customers${q}`);
  },

  // ── Orders ─────────────────────────────────────────────────────────────────

  /** GET /admin/orders */
  getOrders(params?: { page?: number; limit?: number; status?: ApiOrderStatus }): Promise<PaginatedResponse<ApiOrder>> {
    const qs = new URLSearchParams();
    if (params?.page)   qs.set("page",   String(params.page));
    if (params?.limit)  qs.set("limit",  String(params.limit));
    if (params?.status) qs.set("status", params.status);
    const q = qs.toString() ? `?${qs}` : "";
    return apiList<ApiOrder>(`/admin/orders${q}`);
  },

  /** GET /admin/orders/:id */
  getOrderById(id: string): Promise<ApiOrder> {
    return api.get<ApiOrder>(`/admin/orders/${id}`);
  },

  /** PATCH /admin/orders/:id/status */
  async updateOrderStatus(id: string, status: ApiOrderStatus): Promise<ApiOrder> {
    const result = await api.patch<ApiOrder>(`/admin/orders/${id}/status`, { status });
    await refreshStorefront();
    return result;
  },

  // ── Products ───────────────────────────────────────────────────────────────

  /** POST /admin/products */
  async createProduct(payload: CreateProductPayload): Promise<ApiProduct> {
    const result = await api.post<ApiProduct>("/admin/products", payload);
    await refreshStorefront();
    return result;
  },

  /** PUT /admin/products/:id */
  async updateProduct(id: string, payload: UpdateProductPayload): Promise<ApiProduct> {
    const result = await api.put<ApiProduct>(`/admin/products/${id}`, payload);
    await refreshStorefront();
    return result;
  },

  /** DELETE /admin/products/:id — soft delete (deactivates). */
  async deleteProduct(id: string): Promise<void> {
    await api.delete<void>(`/admin/products/${id}`);
    await refreshStorefront();
  },

  /** POST /admin/products/:id/images */
  async addProductImages(id: string, payload: AddProductImagesPayload): Promise<ApiProduct> {
    const result = await api.post<ApiProduct>(`/admin/products/${id}/images`, payload);
    await refreshStorefront();
    return result;
  },

  // ── Inventory ──────────────────────────────────────────────────────────────

  /** GET /admin/inventory — product-level rows with `pagination` meta. */
  async getInventory(params?: {
    lowStock?: boolean;
    page?: number;
    limit?: number;
  }): Promise<InventoryItem[]> {
    const qs = new URLSearchParams();
    if (params?.lowStock) qs.set("lowStock", "true");
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    const q = qs.toString() ? `?${qs}` : "";
    const res = await apiList<InventoryItem>(`/admin/inventory${q}`);
    return res.items;
  },

  /** PATCH /admin/inventory/:productId */
  async updateStock(productId: string, payload: UpdateInventoryPayload): Promise<void> {
    await api.patch<void>(`/admin/inventory/${encodeURIComponent(productId)}`, payload);
    await refreshStorefront();
  },

  // ── Device brands ──────────────────────────────────────────────────────────

  /** GET /devices/brands (public) */
  listBrands(): Promise<ApiBrand[]> {
    return api.get<ApiBrand[]>("/devices/brands", { public: true });
  },

  /** GET /devices/brands/:slug (public) */
  getBrand(slug: string): Promise<ApiBrand> {
    return api.get<ApiBrand>(`/devices/brands/${slug}`, { public: true });
  },

  /** POST /admin/devices/brands */
  async createBrand(payload: CreateBrandPayload): Promise<ApiBrand> {
    const result = await api.post<ApiBrand>("/admin/devices/brands", payload);
    await refreshStorefront();
    return result;
  },

  /** PUT /admin/devices/brands/:id */
  async updateBrand(id: string, payload: UpdateBrandPayload): Promise<ApiBrand> {
    const result = await api.put<ApiBrand>(`/admin/devices/brands/${id}`, payload);
    await refreshStorefront();
    return result;
  },

  /** DELETE /admin/devices/brands/:id */
  async deactivateBrand(id: string): Promise<void> {
    await api.delete<void>(`/admin/devices/brands/${id}`);
    await refreshStorefront();
  },

  // ── Device models ──────────────────────────────────────────────────────────

  /** GET /devices/brands/:slug/models (public) */
  listModels(brandSlug: string): Promise<ApiDeviceModel[]> {
    return api.get<ApiDeviceModel[]>(`/devices/brands/${brandSlug}/models`, { public: true });
  },

  /** POST /admin/devices/models */
  async createDeviceModel(payload: CreateDeviceModelPayload): Promise<ApiDeviceModel> {
    const result = await api.post<ApiDeviceModel>("/admin/devices/models", payload);
    await refreshStorefront();
    return result;
  },

  /** PUT /admin/devices/models/:id */
  async updateDeviceModel(id: string, payload: UpdateDeviceModelPayload): Promise<ApiDeviceModel> {
    const result = await api.put<ApiDeviceModel>(`/admin/devices/models/${id}`, payload);
    await refreshStorefront();
    return result;
  },

  /** DELETE /admin/devices/models/:id */
  async deleteDeviceModel(id: string): Promise<void> {
    await api.delete<void>(`/admin/devices/models/${id}`);
    await refreshStorefront();
  },

  // ── Device types ───────────────────────────────────────────────────────────

  /** GET /admin/devices/types (all, including inactive) */
  listAllDeviceTypes(): Promise<ApiDeviceType[]> {
    return api.get<ApiDeviceType[]>("/admin/devices/types");
  },

  /** POST /admin/devices/types */
  async createDeviceType(payload: { name: string }): Promise<ApiDeviceType> {
    const result = await api.post<ApiDeviceType>("/admin/devices/types", payload);
    await refreshStorefront();
    return result;
  },

  /** PUT /admin/devices/types/:id */
  async updateDeviceType(
    id: string,
    payload: { name?: string; isActive?: boolean }
  ): Promise<ApiDeviceType> {
    const result = await api.put<ApiDeviceType>(`/admin/devices/types/${id}`, payload);
    await refreshStorefront();
    return result;
  },

  /** DELETE /admin/devices/types/:id */
  async deactivateDeviceType(id: string): Promise<void> {
    await api.delete<void>(`/admin/devices/types/${id}`);
    await refreshStorefront();
  },

  // ── Categories ─────────────────────────────────────────────────────────────

  /** GET /categories (public) */
  listCategories(): Promise<ApiCategory[]> {
    return api.get<ApiCategory[]>("/categories", { public: true });
  },

  /** POST /admin/categories */
  async createCategory(payload: CreateCategoryPayload): Promise<ApiCategory> {
    const result = await api.post<ApiCategory>("/admin/categories", payload);
    await refreshStorefront();
    return result;
  },

  /** PUT /admin/categories/:id */
  async updateCategory(id: string, payload: UpdateCategoryPayload): Promise<ApiCategory> {
    const result = await api.put<ApiCategory>(`/admin/categories/${id}`, payload);
    await refreshStorefront();
    return result;
  },

  /** DELETE /admin/categories/:id */
  async deleteCategory(id: string): Promise<void> {
    await api.delete<void>(`/admin/categories/${id}`);
    await refreshStorefront();
  },

  // ── Coupons ────────────────────────────────────────────────────────────────

  /** GET /admin/coupons */
  getCoupons(params?: { isActive?: boolean }): Promise<ApiCoupon[]> {
    const qs = new URLSearchParams();
    if (params?.isActive !== undefined) qs.set("isActive", String(params.isActive));
    const q = qs.toString() ? `?${qs}` : "";
    return api.get<ApiCoupon[]>(`/admin/coupons${q}`);
  },

  /** POST /admin/coupons */
  async createCoupon(payload: CreateCouponPayload): Promise<ApiCoupon> {
    const result = await api.post<ApiCoupon>("/admin/coupons", payload);
    await refreshStorefront();
    return result;
  },

  /** PUT /admin/coupons/:id */
  async updateCoupon(id: string, payload: Partial<CreateCouponPayload>): Promise<ApiCoupon> {
    const result = await api.put<ApiCoupon>(`/admin/coupons/${id}`, payload);
    await refreshStorefront();
    return result;
  },

  /** DELETE /admin/coupons/:id */
  async deleteCoupon(id: string): Promise<void> {
    await api.delete<void>(`/admin/coupons/${id}`);
    await refreshStorefront();
  },

  // ── Reviews ────────────────────────────────────────────────────────────────

  /** GET /admin/reviews/pending */
  getPendingReviews(): Promise<ApiReview[]> {
    return api.get<ApiReview[]>("/admin/reviews/pending");
  },

  /** PATCH /admin/reviews/:id/approve */
  async approveReview(id: string): Promise<ApiReview> {
    const result = await api.patch<ApiReview>(`/admin/reviews/${id}/approve`);
    await refreshStorefront();
    return result;
  },

  /** PATCH /admin/reviews/:id/reject */
  async rejectReview(id: string): Promise<ApiReview> {
    const result = await api.patch<ApiReview>(`/admin/reviews/${id}/reject`);
    await refreshStorefront();
    return result;
  },

  // ── Users ──────────────────────────────────────────────────────────────────

  /** GET /admin/users */
  async getUsers(params?: { page?: number; limit?: number; role?: string; search?: string; isActive?: boolean }): Promise<{ items: AdminUserListItem[]; total: number; page: number; totalPages: number }> {
    const qs = new URLSearchParams();
    if (params?.page)  qs.set("page",  String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.role)  qs.set("role",  params.role);
    if (params?.search) qs.set("search", params.search);
    if (params?.isActive !== undefined) qs.set("isActive", String(params.isActive));
    const q = qs.toString() ? `?${qs}` : "";

    const res = await apiList<AdminUserListItem>(`/admin/users${q}`);
    return {
      items: res.items,
      total: res.total,
      page: res.page,
      totalPages: res.totalPages,
    };
  },

  /** GET /admin/users/:id */
  getUserById(id: string): Promise<AdminUserDetail> {
    return api.get<AdminUserDetail>(`/admin/users/${id}`);
  },

  /** PATCH /admin/users/:id/status */
  updateUserStatus(id: string, payload: UpdateUserStatusPayload): Promise<AdminUserListItem> {
    return api.patch<AdminUserListItem>(`/admin/users/${id}/status`, payload);
  },

  /** PATCH /admin/users/:id/role */
  updateUserRole(id: string, payload: UpdateUserRolePayload): Promise<AdminUserListItem> {
    return api.patch<AdminUserListItem>(`/admin/users/${id}/role`, payload);
  },
};
