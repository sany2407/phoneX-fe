"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Box,
  ImageIcon,
  Loader2 as Loader2,
  Pencil,
  PlusIcon as Plus,
  Loader2 as RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { adminService, type CreateProductPayload } from "@/lib/services/admin.service";
import { productsService } from "@/lib/services/products.service";
import { devicesService } from "@/lib/services/devices.service";
import { uploadMultiple } from "@/lib/services/upload.service";
import type {
  ApiBrand,
  ApiCategory,
  ApiDeviceModel,
  ApiDeviceType,
  ApiProduct,
} from "@/lib/api-types";
import { primaryImage } from "@/lib/product-utils";
import { FINISHES, MATERIALS } from "@/lib/taxonomy";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

// ─── helpers ─────────────────────────────────────────────────────────────────

type ModelWithRelations = ApiDeviceModel & {
  brand?: ApiBrand;
  deviceType?: ApiDeviceType | null;
};

function modelLabelOf(m?: ApiDeviceModel | null): string {
  if (!m) return "";
  return `${m.brand?.name ?? ""} ${m.name}`.trim();
}

// ─── Modal ────────────────────────────────────────────────────────────────────

function Modal({
  title,
  wide = false,
  onClose,
  children,
}: {
  title: string;
  wide?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  // Portaled to document.body: callers render <Modal> inside table rows,
  // and a <div> under <tbody> is invalid HTML (hydration error).
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div
        className={cn(
          "relative z-10 rounded-2xl border bg-card p-6 shadow-xl overflow-y-auto max-h-[90vh] w-full",
          wide ? "max-w-2xl" : "max-w-lg"
        )}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-heading text-lg font-semibold">{title}</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

// ─── Confirm delete ───────────────────────────────────────────────────────────

function ConfirmDelete({
  label,
  onClose,
  onConfirm,
}: {
  label: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Deactivate <strong className="font-semibold text-foreground">{label}</strong>? It will be
        hidden from the storefront and cannot be added to new carts.
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="destructive"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await onConfirm().finally(() => setBusy(false));
          }}
        >
          {busy ? "Deleting…" : "Delete"}
        </Button>
      </div>
    </div>
  );
}

// ─── Product form ─────────────────────────────────────────────────────────────
// One design = one product: a single device model, many design categories,
// its own SKU, price, compare-at price, stock and images.

function ProductForm({
  initial,
  categories,
  allModels,
  brands,
  deviceTypes,
  onSave,
  onClose,
}: {
  initial?: ApiProduct;
  categories: ApiCategory[];
  allModels: ModelWithRelations[];
  brands: ApiBrand[];
  deviceTypes: ApiDeviceType[];
  onSave: (p: ApiProduct) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [desc, setDesc] = useState(initial?.description ?? "");

  // Device model: brand + type narrow the picker, one model selected.
  const [brandId, setBrandId] = useState(
    initial?.deviceModel?.brandId ?? initial?.deviceModel?.brand?.id ?? ""
  );
  const [typeId, setTypeId] = useState(
    initial?.deviceModel?.deviceTypeId ?? initial?.deviceModel?.deviceType?.id ?? ""
  );
  const [modelId, setModelId] = useState(initial?.deviceModelId ?? "");
  const [modelQuery, setModelQuery] = useState(
    modelLabelOf(initial?.deviceModel)
  );

  // Many-to-many categories — at least one required.
  const [categoryIds, setCategoryIds] = useState<string[]>(
    () => (initial?.categories ?? []).map((c) => c.id)
  );

  const [sku, setSku] = useState(initial?.sku ?? "");
  const [price, setPrice] = useState(
    initial ? String(Number(initial.price)) : ""
  );
  const [comparePrice, setComparePrice] = useState(
    initial?.comparePrice != null ? String(Number(initial.comparePrice)) : ""
  );
  const [stock, setStock] = useState(
    initial ? String(initial.stock ?? 0) : "50"
  );
  const [material, setMaterial] = useState(initial?.material ?? "matte");
  const [finish, setFinish] = useState(initial?.finish ?? "satin");
  const [isActive, setActive] = useState(initial?.isActive ?? true);
  const [isFeatured, setFeatured] = useState(initial?.isFeatured ?? false);
  const [isNew, setNew] = useState(initial?.isNew ?? false);

  const [imageInput, setImageInput] = useState("");
  const [images, setImages] = useState<string[]>(initial?.images ?? []);
  const [busy, setBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const filteredModels = useMemo(() => {
    return allModels.filter((m) => {
      const mBrandId = m.brandId ?? m.brand?.id;
      const mTypeId = m.deviceTypeId ?? m.deviceType?.id;
      if (brandId && mBrandId !== brandId) return false;
      if (typeId && mTypeId !== typeId) return false;
      return true;
    });
  }, [allModels, brandId, typeId]);

  const modelResults = useMemo(() => {
    const q = modelQuery.trim().toLowerCase();
    const pool = filteredModels.filter((m) => !brandId || m.id === modelId || true);
    if (!q) return pool.slice(0, 30);
    return pool
      .filter((m) => {
        const brandName = m.brand?.name ?? "";
        return (
          m.name.toLowerCase().includes(q) ||
          brandName.toLowerCase().includes(q)
        );
      })
      .slice(0, 20);
  }, [filteredModels, modelQuery, brandId, modelId]);

  const selectedModel = allModels.find((m) => m.id === modelId);

  function updateBrand(id: string) {
    setBrandId(id);
    setModelId("");
    setModelQuery("");
  }

  function updateType(id: string) {
    setTypeId(id);
    setModelId("");
    setModelQuery("");
  }

  function toggleCategory(id: string) {
    setCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  }

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const urls = await uploadMultiple(Array.from(files).slice(0, 10), "products");
      setImages((prev) => [...prev, ...urls]);
      toast.success(`${urls.length} image${urls.length > 1 ? "s" : ""} uploaded.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function addImage() {
    const url = imageInput.trim();
    if (!url) return;
    setImages((prev) => [...prev, url]);
    setImageInput("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();

    if (!name.trim()) {
      toast.error("Product name is required.");
      return;
    }
    if (!modelId) {
      toast.error("Pick the device model this design is cut for.");
      return;
    }
    if (categoryIds.length === 0) {
      toast.error("Select at least one category.");
      return;
    }
    const skuValue = sku.trim();
    if (!skuValue) {
      toast.error("SKU is required.");
      return;
    }
    const priceNum = Number(price);
    if (!price.trim() || !Number.isFinite(priceNum) || priceNum < 0) {
      toast.error("Enter a valid price.");
      return;
    }
    let compareNum: number | null = null;
    if (comparePrice.trim()) {
      compareNum = Number(comparePrice);
      if (!Number.isFinite(compareNum) || compareNum < 0) {
        toast.error("Compare-at price must be a valid number.");
        return;
      }
    }
    const stockNum = Number(stock || "0");
    if (!Number.isInteger(stockNum) || stockNum < 0) {
      toast.error("Stock must be a non-negative whole number.");
      return;
    }

    const payload: CreateProductPayload = {
      name: name.trim(),
      description: desc.trim() || undefined,
      deviceModelId: modelId,
      categoryIds,
      sku: skuValue,
      price: priceNum,
      comparePrice: compareNum,
      stock: stockNum,
      material,
      finish,
      isNew,
      isFeatured,
      isActive,
      images,
    };

    setBusy(true);
    try {
      const result = initial
        ? await adminService.updateProduct(initial.id, payload)
        : await adminService.createProduct(payload);
      toast.success(initial ? "Product updated." : "Product created.");
      onSave(result);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save product.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {/* Name */}
      <div className="space-y-1.5">
        <Label>Name *</Label>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Neon City"
          required
        />
      </div>

      {/* Description */}
      <div className="space-y-1.5">
        <Label>Description</Label>
        <Input
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Short description of the design…"
        />
      </div>

      {/* Device model — brand + type narrow the list, one model required */}
      <div className="space-y-3 rounded-xl border bg-muted/20 p-3">
        <div>
          <Label>Device model *</Label>
          <p className="mt-0.5 text-xs text-muted-foreground">
            One product is cut for exactly one device model.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="pf-brand">
              Brand
            </Label>
            <select
              id="pf-brand"
              value={brandId}
              onChange={(e) => updateBrand(e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">All brands</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="pf-type">
              Device type
            </Label>
            <select
              id="pf-type"
              value={typeId}
              onChange={(e) => updateType(e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">All types</option>
              {deviceTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs" htmlFor="pf-model">
            Model *
          </Label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="pf-model"
              value={modelQuery}
              onChange={(e) => {
                setModelQuery(e.target.value);
                if (modelId) setModelId("");
              }}
              placeholder="Search model, e.g. iPhone 16 Pro…"
              className="pl-8"
              autoComplete="off"
            />
          </div>
          {modelId && selectedModel ? (
            <p className="text-xs font-medium text-primary">
              ✓ {modelLabelOf(selectedModel)}
            </p>
          ) : (
            <ul className="max-h-44 overflow-y-auto rounded-xl border bg-card shadow-sm">
              {modelResults.length === 0 ? (
                <li className="px-4 py-3 text-sm text-muted-foreground">
                  No models found — change the brand or type filter.
                </li>
              ) : (
                modelResults.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setModelId(m.id);
                        setModelQuery(modelLabelOf(m));
                      }}
                      className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-primary/5"
                    >
                      <span className="font-medium">{m.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {m.brand?.name ?? ""}
                        {m.deviceType?.name ? ` · ${m.deviceType.name}` : ""}
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      </div>

      {/* Categories — many-to-many */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Categories *</Label>
          <span className="text-xs text-muted-foreground">
            {categoryIds.length} selected
          </span>
        </div>
        {categories.length === 0 ? (
          <p className="text-xs italic text-muted-foreground">
            No categories available yet — create one first.
          </p>
        ) : (
          <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-xl border bg-muted/20 p-2">
            {categories.map((c) => {
              const active = categoryIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleCategory(c.id)}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  )}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Pricing + SKU + stock */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="space-y-1.5">
          <Label className="text-xs">Price (₹) *</Label>
          <Input
            type="number"
            min="0"
            step="1"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="499"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Compare at (₹)</Label>
          <Input
            type="number"
            min="0"
            step="1"
            value={comparePrice}
            onChange={(e) => setComparePrice(e.target.value)}
            placeholder="599"
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Stock</Label>
          <Input
            type="number"
            min="0"
            step="1"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            placeholder="50"
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">SKU *</Label>
          <Input
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            placeholder="SKU-IPHONE16-NEON"
            required
          />
        </div>
      </div>

      {/* Material + finish */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs" htmlFor="pf-material">
            Material
          </Label>
          <select
            id="pf-material"
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {MATERIALS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
            {!MATERIALS.some((m) => m.id === material) && material && (
              <option value={material}>{material}</option>
            )}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs" htmlFor="pf-finish">
            Finish
          </Label>
          <select
            id="pf-finish"
            value={finish}
            onChange={(e) => setFinish(e.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {FINISHES.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
            {!FINISHES.some((f) => f.id === finish) && finish && (
              <option value={finish}>{finish}</option>
            )}
          </select>
        </div>
      </div>

      {/* Design images */}
      <div className="space-y-1.5">
        <Label>Design images</Label>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <Button
          type="button"
          variant="outline"
          className="w-full gap-2 border-dashed h-11"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Uploading…
            </>
          ) : (
            <>
              <Upload className="size-4" /> Upload images (up to 10)
            </>
          )}
        </Button>

        <div className="flex gap-2">
          <Input
            value={imageInput}
            onChange={(e) => setImageInput(e.target.value)}
            placeholder="Or paste a URL and press Add"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addImage();
              }
            }}
          />
          <Button type="button" variant="outline" onClick={addImage} className="shrink-0">
            Add
          </Button>
        </div>

        {images.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {images.map((url, i) => (
              <div key={`${url}-${i}`} className="group relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" className="size-16 rounded-lg border object-cover" />
                {i === 0 && (
                  <span className="absolute -bottom-1 left-0 right-0 text-center text-[9px] font-bold text-primary">
                    PRIMARY
                  </span>
                )}
                <button
                  type="button"
                  aria-label="Remove image"
                  onClick={() => setImages((prev) => prev.filter((_, j) => j !== i))}
                  className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-destructive text-white opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Files go to Cloudinary. The first image is the primary one shown on cards.
        </p>
      </div>

      {/* Flags */}
      <div className="flex flex-wrap gap-5 pt-1">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setActive(e.target.checked)}
            className="size-4 accent-primary"
          />
          Active (visible in storefront)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isFeatured}
            onChange={(e) => setFeatured(e.target.checked)}
            className="size-4 accent-primary"
          />
          Featured
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isNew}
            onChange={(e) => setNew(e.target.checked)}
            className="size-4 accent-primary"
          />
          New
        </label>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? (
            <>
              <Loader2 className="mr-1.5 size-4 animate-spin" /> Saving…
            </>
          ) : initial ? (
            "Save changes"
          ) : (
            "Create product"
          )}
        </Button>
      </div>
    </form>
  );
}

// ─── Product row ──────────────────────────────────────────────────────────────

function ProductRow({
  product,
  onEdit,
  onDelete,
}: {
  product: ApiProduct;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const firstImg = primaryImage(product);
  const model = product.deviceModel;
  const modelName = model ? `${model.brand?.name ?? ""} ${model.name}`.trim() : "—";
  const cats = product.categories ?? [];
  const stock = Number(product.stock) || 0;
  const reserved = Number(product.reservedStock) || 0;
  const available = Math.max(0, stock - reserved);

  return (
    <tr className="group border-b last:border-0 hover:bg-muted/20 transition-colors">
      {/* Image + name + SKU */}
      <td className="py-3 pl-4 pr-3">
        <div className="flex items-center gap-2.5">
          {firstImg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={firstImg}
              alt=""
              className="size-10 rounded-lg border object-cover shrink-0"
            />
          ) : (
            <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted">
              <ImageIcon className="size-4 text-muted-foreground" />
            </div>
          )}
          <div className="min-w-0">
            <p className="font-medium text-sm leading-tight max-w-[180px] truncate">
              {product.name}
            </p>
            <p className="text-[11px] font-mono text-muted-foreground truncate">
              {product.sku}
            </p>
          </div>
        </div>
      </td>

      {/* Device model */}
      <td className="py-3 px-3 text-xs">
        <p className="font-medium text-foreground max-w-[150px] truncate">
          {model?.brand?.name ?? "—"}
        </p>
        <p className="text-muted-foreground max-w-[150px] truncate">
          {model?.name ?? ""}
        </p>
      </td>

      {/* Categories */}
      <td className="py-3 px-3">
        {cats.length > 0 ? (
          <div className="flex max-w-[200px] flex-wrap gap-1">
            {cats.map((c) => (
              <span
                key={c.id}
                className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground"
              >
                {c.name}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground/50">—</span>
        )}
      </td>

      {/* Price */}
      <td className="py-3 px-3 text-right tabular-nums">
        <p className="text-sm font-semibold">₹{Number(product.price).toFixed(0)}</p>
        {product.comparePrice != null && Number(product.comparePrice) > Number(product.price) && (
          <s className="text-[11px] text-muted-foreground/70">
            ₹{Number(product.comparePrice).toFixed(0)}
          </s>
        )}
      </td>

      {/* Stock */}
      <td className="py-3 px-3 text-right">
        <span
          className={cn(
            "tabular-nums text-sm font-semibold",
            available === 0
              ? "text-destructive"
              : available < 5
                ? "text-amber-600"
                : "text-emerald-700"
          )}
        >
          {available}
        </span>
        {reserved > 0 && (
          <span className="ml-1 text-[10px] text-muted-foreground">+{reserved} held</span>
        )}
      </td>

      {/* Status */}
      <td className="py-3 px-3">
        <div className="flex flex-wrap gap-1">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
              product.isActive
                ? "bg-emerald-100 text-emerald-700"
                : "bg-muted text-muted-foreground"
            )}
          >
            {product.isActive ? "Active" : "Inactive"}
          </span>
          {product.isFeatured && (
            <span className="rounded-full bg-electric-soft px-2 py-0.5 text-[11px] font-semibold text-primary">
              Featured
            </span>
          )}
          {product.isNew && (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">
              New
            </span>
          )}
        </div>
      </td>

      {/* Actions */}
      <td className="py-3 pl-3 pr-4">
        <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity focus-within:opacity-100">
          <button
            onClick={onEdit}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-primary/10 hover:text-primary transition-colors"
            aria-label={`Edit ${product.name}`}
          >
            <Pencil className="size-3.5" />
          </button>
          <button
            onClick={onDelete}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
            aria-label={`Delete ${product.name}`}
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminProductsPage() {
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [allModels, setAllModels] = useState<ModelWithRelations[]>([]);
  const [brands, setBrands] = useState<ApiBrand[]>([]);
  const [deviceTypes, setDeviceTypes] = useState<ApiDeviceType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);

  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ApiProduct | null>(null);
  const [delTarget, setDelTarget] = useState<ApiProduct | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      // Storefront list endpoint — returns products with deviceModel + categories
      productsService.list({ page, limit: 20 }),
      adminService.listCategories(),
      // All device models for the product form (type-based sweep, ~4 requests).
      devicesService.getAllModels(),
      devicesService.getBrands(),
      devicesService.getDeviceTypes(),
    ])
      .then(([res, cats, models, brandList, types]) => {
        if (cancelled) return;
        setProducts(res.items);
        setTotalPages(res.pagination.totalPages ?? 1);
        setTotal(res.pagination.total ?? res.items.length);
        setCategories(Array.isArray(cats) ? cats : []);
        setAllModels(Array.isArray(models) ? (models as ModelWithRelations[]) : []);
        setBrands(Array.isArray(brandList) ? brandList : []);
        setDeviceTypes(Array.isArray(types) ? types : []);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page, refreshKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => {
      const model = p.deviceModel
        ? `${p.deviceModel.brand?.name ?? ""} ${p.deviceModel.name}`.toLowerCase()
        : "";
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        model.includes(q) ||
        (p.categories ?? []).some((c) => c.name.toLowerCase().includes(q))
      );
    });
  }, [products, search]);

  if (error)
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <Box className="mb-3 size-10 text-muted-foreground" />
        <p className="font-semibold">Failed to load products</p>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        <Button onClick={() => setRefreshKey((k) => k + 1)} className="mt-4" size="sm">
          Retry
        </Button>
      </div>
    );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Products</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {loading ? "Loading…" : `${total} product${total !== 1 ? "s" : ""} · one design per device model`}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" className="gap-1.5" onClick={() => setAddOpen(true)}>
            <Plus className="size-3.5" /> Add product
          </Button>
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
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, category, device or SKU…"
          className="h-10 pl-9"
        />
      </div>

      {/* Explainer */}
      <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-electric-soft/40 px-4 py-3 text-sm">
        <Box className="mt-0.5 size-4 shrink-0 text-primary" />
        <p className="text-muted-foreground leading-relaxed">
          <strong className="font-semibold text-foreground">Product</strong> = one complete
          design cut for a single device model, with its own SKU, price and stock. Map it to as
          many design categories as you like.
        </p>
      </div>

      {/* Table */}
      <Card className="overflow-hidden gap-0 py-0 text-base shadow-sm">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full rounded-lg" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center py-16 text-center">
            <Box className="mb-3 size-8 text-muted-foreground" />
            <p className="font-semibold">
              {search ? `No results for "${search}"` : "No products yet"}
            </p>
            {!search && (
              <p className="mt-1 text-sm text-muted-foreground">
                Add your first skin design to get started.
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="py-3 pl-4 pr-3">Product</th>
                  <th className="py-3 px-3">Device model</th>
                  <th className="py-3 px-3">Categories</th>
                  <th className="py-3 px-3 text-right">Price</th>
                  <th className="py-3 px-3 text-right">Available</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 pl-3 pr-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <ProductRow
                    key={p.id}
                    product={p}
                    onEdit={() => setEditTarget(p)}
                    onDelete={() => setDelTarget(p)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <>
            <Separator />
            <div className="flex items-center justify-between px-5 py-3 text-sm">
              <p className="text-muted-foreground">
                Page {page} of {totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      {/* Modals */}
      {addOpen && (
        <Modal title="Add skin design" wide onClose={() => setAddOpen(false)}>
          <ProductForm
            categories={categories}
            allModels={allModels}
            brands={brands}
            deviceTypes={deviceTypes}
            onSave={(p) => {
              setProducts((prev) => [p, ...prev]);
              setTotal((t) => t + 1);
              setAddOpen(false);
            }}
            onClose={() => setAddOpen(false)}
          />
        </Modal>
      )}
      {editTarget && (
        <Modal title="Edit product" wide onClose={() => setEditTarget(null)}>
          <ProductForm
            initial={editTarget}
            categories={categories}
            allModels={allModels}
            brands={brands}
            deviceTypes={deviceTypes}
            onSave={(p) => {
              setProducts((prev) => prev.map((x) => (x.id === p.id ? p : x)));
              setEditTarget(null);
            }}
            onClose={() => setEditTarget(null)}
          />
        </Modal>
      )}
      {delTarget && (
        <Modal title="Delete product" onClose={() => setDelTarget(null)}>
          <ConfirmDelete
            label={delTarget.name}
            onClose={() => setDelTarget(null)}
            onConfirm={async () => {
              await adminService.deleteProduct(delTarget.id);
              toast.success(`"${delTarget.name}" deactivated.`);
              setProducts((prev) => prev.filter((p) => p.id !== delTarget.id));
              setTotal((t) => Math.max(0, t - 1));
              setDelTarget(null);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
