"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { MaterialId } from "@/lib/types";
import type { DeviceKind } from "@/lib/live-devices";
import { SKIN_TYPES, customPriceLabel } from "@/lib/custom-pricing";
import { cn } from "@/lib/utils";

export function SkinTypeSelector({
  kind,
  value,
  onChange,
}: {
  kind: DeviceKind;
  value: MaterialId;
  onChange: (t: MaterialId) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">Skin type</legend>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {SKIN_TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={value === t.id}
            onClick={() => onChange(t.id)}
            title={t.description}
            className={cn(
              "press rounded-lg border px-3 py-2.5 text-left",
              value === t.id
                ? "border-transparent ring-2 ring-primary"
                : "hover:bg-muted"
            )}
          >
            <span className="block text-sm font-medium">{t.label}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {customPriceLabel(kind, t.id)}
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function UploadField({
  onImage,
  onCloudinaryUrl,
  label = "Upload your design",
  variant = "default",
}: {
  /**
   * Called with a local data URL immediately for instant preview — no network wait.
   */
  onImage: (dataUrl: string) => void;
  /**
   * Called with the Cloudinary URL once the upload completes.
   * Wire this to the state used for `customImageUrl` when adding to cart.
   */
  onCloudinaryUrl?: (url: string) => void;
  label?: string;
  variant?: "default" | "outline";
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (!file.type.startsWith("image/")) {
            toast.error("Please choose a PNG or JPG image.");
            return;
          }

          // 1. Show preview instantly using a local data URL
          const { fileToDownscaledDataURL } = await import("@/lib/editor/image-upload");
          try {
            const dataUrl = await fileToDownscaledDataURL(file);
            onImage(dataUrl);
            toast.success("Artwork added — uploading to server…");
          } catch {
            toast.error("That image could not be processed. Try another file.");
            return;
          }

          // 2. Upload to Cloudinary in the background
          if (onCloudinaryUrl) {
            setUploading(true);
            try {
              const { customSkinsService } = await import("@/lib/services/custom-skins.service");
              const result = await customSkinsService.uploadImage(file);
              onCloudinaryUrl(result.url);
              toast.success("Artwork ready to print");
            } catch (err) {
              toast.error(
                err instanceof Error
                  ? err.message
                  : "Upload failed — your preview is still visible but the image wasn't saved."
              );
            } finally {
              setUploading(false);
            }
          }
        }}
      />
      <Button
        type="button"
        variant={variant}
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="gap-2"
      >
        {uploading && (
          <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
        )}
        {uploading ? "Uploading…" : label}
      </Button>
    </>
  );
}
