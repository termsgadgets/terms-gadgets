import "server-only";
import { cloudinaryStorage, cloudinaryUrlPrefix } from "./cloudinary";
import { r2Storage, r2UrlPrefix } from "./r2";
import type { StorageProvider } from "./types";

export * from "./types";

/**
 * The active storage provider.
 * `STORAGE_PROVIDER=cloudinary|r2` overrides the default, which is Cloudinary
 * in development and R2 in production.
 */
export function getStorage(): StorageProvider {
  const configured = process.env.STORAGE_PROVIDER?.toLowerCase();
  const name = configured || (process.env.NODE_ENV === "production" ? "r2" : "cloudinary");

  if (name === "cloudinary") return cloudinaryStorage;
  if (name === "r2") return r2Storage;
  throw new Error(`Unknown STORAGE_PROVIDER "${configured}". Use "cloudinary" or "r2".`);
}

/**
 * True when a URL points at one of *our* storage locations. Saved image URLs
 * are checked with this so an admin form can't be used to store arbitrary
 * third-party links. Both providers are accepted so switching doesn't
 * invalidate images that were already uploaded.
 */
export function isStorageUrl(url: string) {
  return [cloudinaryUrlPrefix(), r2UrlPrefix()].some((prefix) => prefix && url.startsWith(prefix));
}
