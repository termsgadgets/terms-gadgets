import { createImageUploadAction } from "@/app/actions/uploads";
import { isActionError } from "./actions";
import { IMAGE_CONTENT_TYPES, MAX_IMAGE_BYTES, type UploadFolder } from "./storage/types";

/** Client-side pre-check, so obviously bad files fail before any request. */
export function validateImageFile(file: File): string | null {
  if (!(IMAGE_CONTENT_TYPES as readonly string[]).includes(file.type)) return "Use a JPG, PNG, WebP or AVIF image.";
  if (file.size > MAX_IMAGE_BYTES) return `Images must be ${MAX_IMAGE_BYTES / 1024 / 1024} MB or smaller.`;
  return null;
}

/**
 * Uploads an image straight from the browser to the configured storage and
 * returns its public URL. Throws an Error with a user-facing message on failure.
 */
export async function uploadImage(file: File, folder: UploadFolder): Promise<string> {
  const invalid = validateImageFile(file);
  if (invalid) throw new Error(invalid);

  const target = await createImageUploadAction({ contentType: file.type, size: file.size, folder });
  if (isActionError(target)) throw new Error(target.error);

  if (target.provider === "cloudinary") {
    const body = new FormData();
    for (const [key, value] of Object.entries(target.fields)) body.append(key, value);
    body.append("file", file);

    const res = await fetch(target.url, { method: "POST", body });
    const json = (await res.json().catch(() => null)) as { secure_url?: string; error?: { message?: string } } | null;
    if (!res.ok || !json?.secure_url) throw new Error(json?.error?.message ?? "The upload failed. Please try again.");
    return json.secure_url;
  }

  const res = await fetch(target.url, { method: "PUT", headers: target.headers, body: file });
  if (!res.ok) throw new Error("The upload failed. Please try again.");
  return target.publicUrl;
}
