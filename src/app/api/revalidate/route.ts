import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { API_BASE_URL } from "@/lib/api-base";

/**
 * On-demand storefront cache invalidation.
 *
 * Catalogue pages are ISR-cached (5–10 min) to stay inside the backend's rate
 * limit. Without this hook an admin edit (new product, model, brand, category,
 * stock…) stays invisible on the public site until the cache expires. The
 * admin panel calls this after every catalogue mutation so the change is
 * visible on the very next request.
 *
 * Only authenticated ADMIN / SUPER_ADMIN callers may trigger it; the bearer
 * token is verified against the backend's `/auth/me` endpoint.
 */
export async function POST(req: NextRequest) {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  let role: string | undefined;
  try {
    const res = await fetch(`${API_BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    const json = (await res.json()) as { data?: { role?: string }; role?: string };
    role = json.data?.role ?? json.role;
  } catch {
    return NextResponse.json({ success: false, error: "Auth check failed" }, { status: 502 });
  }

  if (role !== "ADMIN" && role !== "SUPER_ADMIN") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  // Purge every storefront route (and their data-cache entries) under the
  // root layout: home, /shop, /designs, /devices, /products, /offers, sitemap.
  revalidatePath("/", "layout");

  return NextResponse.json({ success: true, revalidatedAt: new Date().toISOString() });
}
