"use client";

import type { UploadFolder } from "@/lib/storage/types";
import { uploadImage, validateImageFile } from "@/lib/upload-image";
import { cn } from "@/lib/utils";
import { GalleryAdd } from "iconsax-reactjs";
import { Loader2, RefreshCw, X } from "lucide-react";
import { useId, useRef, useState } from "react";

type Props = {
  /** Uploaded image URL ("" when empty). */
  value: string;
  onChange: (url: string) => void;
  folder: UploadFolder;
  /** Reports upload start/finish so forms can block saving meanwhile. */
  onUploadingChange?: (uploading: boolean) => void;
  label?: string;
  className?: string;
};

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";

/**
 * Click or drop an image to upload it straight to storage (Cloudinary in
 * development, R2 in production). Shows a local preview while uploading.
 */
export default function ImageUpload({ value, onChange, folder, onUploadingChange, label = "Upload image", className }: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file || uploading) return;
    const invalid = validateImageFile(file);
    if (invalid) return setError(invalid);

    setError(null);
    const localUrl = URL.createObjectURL(file);
    setPreview(localUrl);
    setUploading(true);
    onUploadingChange?.(true);

    try {
      onChange(await uploadImage(file, folder));
    } catch (e) {
      setError(e instanceof Error ? e.message : "The upload failed. Please try again.");
    } finally {
      URL.revokeObjectURL(localUrl);
      setPreview(null);
      setUploading(false);
      onUploadingChange?.(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const shown = preview ?? value;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFile(e.dataTransfer.files[0]);
        }}
        className={cn(
          "group relative aspect-square w-full overflow-hidden rounded-xl border bg-stone-50 transition",
          dragging ? "border-secondary ring-2 ring-secondary/30" : error ? "border-red-300" : "border-dashed border-stone-300",
          shown && !dragging && "border-solid border-stone-200",
        )}
      >
        {shown ? (
          // Local blob previews and storage URLs: a plain <img> needs no next/image host config.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt="" className={cn("size-full object-cover", uploading && "opacity-50")} />
        ) : null}

        <label
          htmlFor={inputId}
          className={cn(
            "absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-1 p-2 text-center text-[11px] font-medium text-stone-500",
            shown && "bg-black/0 text-transparent transition group-hover:bg-black/40 group-hover:text-white",
            uploading && "cursor-wait",
          )}
        >
          {uploading ? (
            <Loader2 className="size-5 animate-spin text-font" aria-label="Uploading" />
          ) : shown ? (
            <>
              <RefreshCw size={16} />
              Replace
            </>
          ) : (
            <>
              <GalleryAdd size={22} />
              {label}
            </>
          )}
        </label>

        {value && !uploading && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Remove image"
            className="absolute top-1 right-1 grid size-6 place-content-center rounded-full bg-background/90 text-stone-600 opacity-0 shadow transition group-hover:opacity-100 focus-visible:opacity-100"
          >
            <X size={14} />
          </button>
        )}

        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={ACCEPT}
          disabled={uploading}
          onChange={(e) => handleFile(e.target.files?.[0])}
          className="sr-only"
        />
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
