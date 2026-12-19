"use client";

import { useEffect, useState, useMemo } from "react";
import {
  BoxIcon as Package,
  Loader2 as RefreshCw,
  Save,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { adminService } from "@/lib/services/admin.service";
import type { InventoryItem } from "@/lib/api-types";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { formatINR } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

function StockCell({
  item,
  onUpdated,
}: {
  item: InventoryItem;
  onUpdated: (stock: number) => void;
}) {
  const [value, setValue] = useState(String(item.stock));
  const [busy, setBusy] = useState(false);
  const dirty = value !== String(item.stock);

  // Keep the input in sync when the row is refreshed from the server.
  useEffect(() => {
    setValue(String(item.stock));
  }, [item.stock]);

  async function save() {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0) {
      toast.error("Enter a valid stock number.");
      return;
    }
    if (n < (item.reservedStock ?? 0)) {
      toast.error(`Stock cannot be lower than reserved stock (${item.reservedStock ?? 0}).`);
      return;
    }
    setBusy(true);
    try {
      // PATCH /admin/inventory/:productId — product-level stock update.
      await adminService.updateStock(item.id, { stock: n });
      onUpdated(n);
      toast.success(`Stock updated to ${n}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update stock.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-1.5">
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && dirty && save()}
        className="h-7 w-20 text-center text-sm tabular-nums"
        inputMode="numeric"
        aria-label={`Stock for ${item.name}`}
      />
      {dirty && (
        <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" disabled={busy} onClick={save}>
          <Save className="size-3" />
          {busy ? "…" : "Save"}
        </Button>
      )}
    </div>
  );
}

export default function AdminInventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    adminService
      .getInventory({ limit: 100 })
      .then((d) => {
        if (!cancelled) setItems(d);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => {
      const model = i.deviceModel
        ? `${i.deviceModel.brand?.name ?? ""} ${i.deviceModel.name}`.toLowerCase()
        : "";
      return (
        i.name.toLowerCase().includes(q) ||
        model.includes(q) ||
        i.sku.toLowerCase().includes(q) ||
        (i.categories ?? []).some((c) => c.name.toLowerCase().includes(q))
      );
    });
  }, [items, search]);

  const lowStock = items.filter((i) => i.isLowStock).length;

  function applyStock(productId: string, stock: number) {
    setItems((prev) =>
      prev.map((i) => {
        if (i.id !== productId) return i;
        const availableStock = Math.max(0, stock - (i.reservedStock ?? 0));
        return {
          ...i,
          stock,
          availableStock,
          isLowStock: availableStock < 5,
        };
      })
    );
  }

  if (error)
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <Package className="mb-3 size-10 text-muted-foreground" />
        <p className="font-semibold">Failed to load inventory</p>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        <Button onClick={() => setRefreshKey((k) => k + 1)} className="mt-4" size="sm">
          Retry
        </Button>
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inventory</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {loading ? "Loading…" : `${items.length} products · `}
            {!loading && lowStock > 0 && (
              <span className="font-semibold text-amber-600">{lowStock} low stock</span>
            )}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setRefreshKey((k) => k + 1)}
          disabled={loading}
          className="gap-1.5"
        >
          <RefreshCw className={cn("size-3.5", loading && "animate-spin")} /> Refresh
        </Button>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search product, device, SKU, category…"
          className="h-10 pl-9"
        />
      </div>

      <Card className="overflow-hidden gap-0 py-0 text-base shadow-sm">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center py-16 text-center">
            <Package className="mb-3 size-8 text-muted-foreground" />
            <p className="font-semibold">No products found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="py-3 pl-5 pr-3">Product</th>
                  <th className="py-3 px-3">Device</th>
                  <th className="py-3 px-3">Categories</th>
                  <th className="py-3 px-3">SKU</th>
                  <th className="py-3 px-3 text-right">Price</th>
                  <th className="py-3 px-3 text-right">Reserved</th>
                  <th className="py-3 pl-3 pr-5">Stock</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    className={cn(
                      "border-b last:border-0 hover:bg-muted/30 transition-colors",
                      item.availableStock === 0 && "bg-red-50/40",
                      item.availableStock > 0 && item.isLowStock && "bg-amber-50/40"
                    )}
                  >
                    <td className="py-3 pl-5 pr-3 font-medium max-w-[200px] truncate">
                      {item.name}
                      {!item.isActive && (
                        <span className="ml-1.5 text-[10px] font-semibold uppercase text-muted-foreground">
                          inactive
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs text-muted-foreground max-w-[160px] truncate">
                      {item.deviceModel
                        ? `${item.deviceModel.brand?.name ?? ""} ${item.deviceModel.name}`.trim()
                        : "—"}
                    </td>
                    <td className="py-3 px-3 text-xs text-muted-foreground max-w-[180px] truncate">
                      {(item.categories ?? []).map((c) => c.name).join(", ") || "—"}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-muted-foreground">
                      {item.sku}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-medium">
                      {formatINR(Number(item.price))}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-xs text-muted-foreground">
                      {item.reservedStock ?? 0}
                    </td>
                    <td className="py-3 pl-3 pr-5">
                      <StockCell
                        item={item}
                        onUpdated={(stock) => applyStock(item.id, stock)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && filtered.length > 0 && (
          <>
            <Separator />
            <p className="px-5 py-3 text-xs text-muted-foreground">
              Showing {filtered.length} of {items.length} products
            </p>
          </>
        )}
      </Card>
    </div>
  );
}
