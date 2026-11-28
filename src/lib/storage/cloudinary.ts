import "server-only";
import { createHash } from "node:crypto";
import type { CreateUploadInput, StorageProvider, UploadTarget } from "./types";

/**
 * Cloudinary (development). Uses *signed* direct uploads: the server signs the
 * upload parameters with the API secret, and the browser posts the file
 * straight to Cloudinary. The secret never leaves the server.
 *
 * Env: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET,
 *      CLOUDINARY_UPLOAD_FOLDER (optional, default "terms-gadgets").
 */

function getConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  const missing = [
    !cloudName && "CLOUDINARY_CLOUD_NAME",
    !apiKey && "CLOUDINARY_API_KEY",
    !apiSecret && "CLOUDINARY_API_SECRET",
  ].filter(Boolean);
  if (missing.length) throw new Error(`Cloudinary is not configured. Missing: ${missing.join(", ")}`);

  return {
    cloudName: cloudName!,
    apiKey: apiKey!,
    apiSecret: apiSecret!,
    rootFolder: process.env.CLOUDINARY_UPLOAD_FOLDER || "terms-gadgets",
  };
}

/**
 * Cloudinary signature: every signed param sorted by name, joined as
 * `key=value&…`, with the API secret appended, then SHA-1 (hex).
 */
function sign(params: Record<string, string>, apiSecret: string) {
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1").update(payload + apiSecret).digest("hex");
}

/** Public URL prefix of this account's assets. */
export function cloudinaryUrlPrefix() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  return cloudName ? `https://res.cloudinary.com/${cloudName}/` : null;
}

export const cloudinaryStorage: StorageProvider = {
  name: "cloudinary",

  async createUpload({ folder }: CreateUploadInput): Promise<UploadTarget> {
    const { cloudName, apiKey, apiSecret, rootFolder } = getConfig();

    // Everything in `signed` must be sent exactly as signed. Cloudinary rejects
    // signatures older than one hour.
    const signed = {
      allowed_formats: "jpg,jpeg,png,webp,avif",
      folder: `${rootFolder}/${folder}`,
      timestamp: String(Math.floor(Date.now() / 1000)),
    };

    return {
      provider: "cloudinary",
      url: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      fields: { ...signed, api_key: apiKey, signature: sign(signed, apiSecret) },
    };
  },
};
