/**
 * Canonical API base URL for every server-side and browser request.
 *
 * `NEXT_PUBLIC_API_URL` is inlined at build time, so a stale hosting env var
 * follows the bundle around. The live production backend is the Render
 * service (`phonex-be.onrender.com`). Older deployments still point at
 * `phonexbe.innocollab.in`, which is no longer reachable — normalize that dead
 * host to the live Render API so a stale env var cannot ship a broken
 * storefront.
 *
 * Keep the local fallback in sync with the backend's `/api/v1` prefix.
 */
const LOCAL_FALLBACK = "http://localhost:5000/api/v1";
const DEAD_HOST = "https://phonexbe.innocollab.in";
const LIVE_HOST = "https://phonex-be.onrender.com";

function resolveApiBase(raw: string | undefined): string {
  const base = (raw?.trim() || LOCAL_FALLBACK).replace(/\/+$/, "");
  return base.startsWith(DEAD_HOST)
    ? LIVE_HOST + base.slice(DEAD_HOST.length)
    : base;
}

export const API_BASE_URL = resolveApiBase(process.env.NEXT_PUBLIC_API_URL);
