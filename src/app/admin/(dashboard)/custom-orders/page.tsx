"use client";

import { useEffect, useState, useMemo } from "react";
import {
  Download, ExternalLink, ImageOff, RefreshCw, Search,
} from "lucide-react";
import { customSkinsService, type CustomSkinOrder } from "@/lib/services/custom-skins.service";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { formatINR } from "@/lib/utils";
import { cn } from "@/lib/utils";

const STATUS_BADGE: Record<string, string> = {
  PENDING_PAYMENT: "bg-amber-100 text-amber-800",
  CONFIRMED:       "bg-blue-100 text-blue-800",
  DESIGNING:       "bg-violet-100 text-violet-800",
  PRINTING:        "bg-cyan-100 text-cyan-800",
  PACKED:          "bg-teal-100 text-teal-800",
  SHIPPED:         "bg-indigo-100 text-indigo-800",
  DELIVERED:       "bg-emerald-100 text-emerald-800",
  CANCELLED:       "bg-red-100 text-red-800",
};

function statusLabel(s: string) {
  return s.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function CustomOrdersPage() {
  const [orders,     setOrders]     = useState<CustomSkinOrder[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState<string | null>(null);
  const [search,     setSearch]     = useState("");
  const [expanded,   setExpanded]   = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(null);
    customSkinsService.getCustomOrders()
      .then((d) => { if (!cancelled) setOrders(Array.isArray(d) ? d : []); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : "Failed."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [refreshKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) =>
      o.id.toLowerCase().includes(q) ||
      o.orderNumber?.toLowerCase().includes(q) ||
      o.user?.name?.toLowerCase().includes(q) ||
      o.user?.email?.toLowerCase().includes(q)
    );
  }, [orders, search]);

  if (error) return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <ImageOff className="mb-3 size-10 text-muted-foreground" />
      <p className="font-semibold">Failed to load custom orders</p>
      <p className="mt-1 text-sm text-muted-foreground">{error}</p>
      <Button onClick={() => setRefreshKey((k) => k + 1)} className="mt-4" size="sm">Retry</Button>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Custom skin orders</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {loading ? "Loading…" : `${orders.length} orders with customer-uploaded artwork`}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setRefreshKey((k) => k + 1)}
          disabled={loading} className="gap-1.5">
          <RefreshCw className={cn("size-3.5", loading && "animate-spin")} /> Refresh
        </Button>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Search order ID or customer…" className="h-10 pl-9" />
      </div>

      {/* Orders */}
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-lg" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center py-16 text-center">
            <ImageOff className="mb-3 size-8 text-muted-foreground" />
            <p className="font-semibold">{search ? `No results for "${search}"` : "No custom skin orders yet"}</p>
          </div>
        ) : (
          <ul className="divide-y">
            {filtered.map((order) => {
              const customItems = order.items.filter((i) => i.isCustomSkin && i.customImageUrl);
              const isOpen = expanded === order.id;

              return (
                <li key={order.id}>
                  {/* Order row */}
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : order.id)}
                    className="flex w-full items-start gap-4 p-5 text-left hover:bg-muted/30 transition-colors"
                  >
                    {/* First custom image preview */}
                    {customItems[0]?.customImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={customItems[0].customImageUrl}
                        alt="Custom artwork"
                        className="size-14 shrink-0 rounded-lg border object-cover"
                      />
                    ) : (
                      <div className="grid size-14 shrink-0 place-items-center rounded-lg bg-muted">
                        <ImageOff className="size-5 text-muted-foreground" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-primary">
                          #{order.orderNumber ?? order.id.slice(0, 10).toUpperCase()}
                        </span>
                        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          STATUS_BADGE[order.status] ?? "bg-muted text-muted-foreground")}>
                          {statusLabel(order.status)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(order.createdAt).toLocaleDateString("en-IN", {
                            day: "numeric", month: "short", year: "numeric"
                          })}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium">
                        {order.user?.name ?? "Guest"}{" "}
                        <span className="font-normal text-muted-foreground">
                          {order.user?.email ? `· ${order.user.email}` : ""}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {customItems.length} custom item{customItems.length !== 1 ? "s" : ""} · {formatINR(Number(order.total) || 0)}
                      </p>
                    </div>

                    <span className="text-xs text-muted-foreground shrink-0">
                      {isOpen ? "▲ Hide" : "▼ Details"}
                    </span>
                  </button>

                  {/* Expanded — show each custom item with image + download */}
                  {isOpen && (
                    <div className="border-t bg-muted/20 p-5">
                      <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Custom items to print
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {customItems.map((item) => (
                          <div key={item.id} className="overflow-hidden rounded-xl border bg-card shadow-sm">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.customImageUrl!}
                              alt="Customer artwork"
                              className="aspect-square w-full object-cover"
                            />
                            <div className="p-3">
                              <p className="text-sm font-medium">
                                {item.product?.deviceModel?.brand?.name ?? "Device"}{" "}
                                {item.product?.deviceModel?.name ?? "Unknown model"}
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                Qty: {item.quantity} · {formatINR(Number(item.unitPrice) || 0)} each
                              </p>
                              <div className="mt-2.5 flex gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="flex-1 gap-1.5 text-xs"
                                  asChild
                                >
                                  <a href={item.customImageUrl!} download target="_blank" rel="noopener noreferrer">
                                    <Download className="size-3.5" /> Download
                                  </a>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="gap-1.5 text-xs"
                                  asChild
                                >
                                  <a href={item.customImageUrl!} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink className="size-3.5" />
                                  </a>
                                </Button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {!loading && filtered.length > 0 && (
          <>
            <Separator />
            <p className="px-5 py-3 text-xs text-muted-foreground">
              {filtered.length} of {orders.length} custom orders
            </p>
          </>
        )}
      </div>
    </div>
  );
}
