import { NextRequest, NextResponse } from "next/server";
import { API_BASE_URL } from "@/lib/api-base";

/**
 * Route protection middleware.
 *
 * - Customer routes: require any valid access token → redirect to /login
 * - Admin routes (/admin/**): require token + ADMIN/SUPER_ADMIN role cookie
 *   → redirect to /admin/login
 * - /admin/login: redirect already-authenticated admins to /admin
 *
 * Token storage note: Zustand persists auth state to localStorage which is
 * inaccessible in Edge middleware. We mirror two cookies after login:
 *   phonex_access_token  — presence signals "logged in"
 *   phonex_role          — value signals role (CUSTOMER | ADMIN | SUPER_ADMIN)
 */

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const PROTECTED_PREFIXES = [
  "/account",
  "/cart",
  "/checkout",
  "/orders",
  "/wishlist",
];

const AUTH_ONLY_PATHS = ["/login", "/signup", "/forgot-password"];

const ADMIN_ROLES = new Set(["ADMIN", "SUPER_ADMIN"]);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));
}

function isAuthPage(pathname: string): boolean {
  return AUTH_ONLY_PATHS.some((p) => pathname.startsWith(p));
}

// ---------------------------------------------------------------------------
// Product URL canonicalization (/products/{category}/{descriptive-slug})
// ---------------------------------------------------------------------------

const PRODUCT_CANONICAL_TTL_MS = 5_000;
const productCanonicalCache = new Map<
  string,
  { canonicalPath: string | null; expiresAt: number }
>();

/**
 * Resolve a product slug (current OR legacy) to its canonical storefront path.
 * Cached briefly so verifying canonical URLs does not double API traffic.
 */
async function resolveCanonicalProductPath(slug: string): Promise<string | null> {
  const now = Date.now();
  const cached = productCanonicalCache.get(slug);
  if (cached && cached.expiresAt > now) return cached.canonicalPath;

  let canonicalPath: string | null = null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/products/${encodeURIComponent(slug)}`,
      { headers: { Accept: "application/json" }, cache: "no-store" }
    );
    if (res.ok) {
      const json = (await res.json()) as {
        data?: { slug?: string; categories?: { slug?: string }[] };
      };
      const product = json.data ?? json;
      const categorySlug = (product as { categories?: { slug?: string }[] })
        ?.categories?.[0]?.slug;
      const currentSlug = (product as { slug?: string })?.slug;
      if (categorySlug && currentSlug) {
        canonicalPath = `/products/${categorySlug}/${currentSlug}`;
      }
    }
  } catch {
    // Fail open — the page itself handles API/not-found states.
  }

  if (productCanonicalCache.size > 500) productCanonicalCache.clear();
  productCanonicalCache.set(slug, {
    canonicalPath,
    expiresAt: now + PRODUCT_CANONICAL_TTL_MS,
  });
  return canonicalPath;
}

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // ---- Product URL canonicalization ---------------------------------------
  // Old flat URLs (/products/<slug>), legacy slugs and wrong/missing category
  // segments get a real HTTP 301 to /products/{category}/{slug}.
  if (pathname.startsWith("/products/")) {
    const segments = pathname.split("/").filter(Boolean); // ["products", ...]
    if (segments.length === 2 || segments.length === 3) {
      let slug = segments[segments.length - 1];
      try {
        slug = decodeURIComponent(slug);
      } catch {
        // keep raw segment
      }
      const canonicalPath = await resolveCanonicalProductPath(slug);
      if (canonicalPath && canonicalPath !== pathname) {
        const target = new URL(canonicalPath, request.url);
        target.search = request.nextUrl.search;
        return NextResponse.redirect(target, 301);
      }
    }
  }

  const token = request.cookies.get("phonex_access_token")?.value;
  const role  = request.cookies.get("phonex_role")?.value ?? "";

  const isLoggedIn  = Boolean(token);
  const isAdmin     = ADMIN_ROLES.has(role);

  // ---- Admin routes --------------------------------------------------------

  if (pathname.startsWith("/admin")) {
    // /admin/login is public for unauthenticated admins
    if (pathname.startsWith("/admin/login")) {
      // Already an admin → skip login page
      if (isLoggedIn && isAdmin) {
        return NextResponse.redirect(new URL("/admin", request.url));
      }
      return NextResponse.next();
    }

    // Every other /admin/** requires an admin token
    if (!isLoggedIn || !isAdmin) {
      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }

    return NextResponse.next();
  }

  // ---- Customer auth routes ------------------------------------------------

  if (isProtected(pathname) && !isLoggedIn) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthPage(pathname) && isLoggedIn) {
    return NextResponse.redirect(new URL("/account", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
