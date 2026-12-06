import "server-only";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import type { CreateUploadInput, ImageContentType, StorageProvider, UploadTarget } from "./types";

/**
 * Cloudflare R2 (production), through its S3-compatible API. The server
 * creates a short-lived presigned PUT URL; the browser uploads the file
 * directly to the bucket.
 *
 * Env: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET,
 *      R2_PUBLIC_URL (r2.dev URL or custom domain serving the bucket).
 *
 * Bucket setup: add a CORS rule allowing PUT from your site's origin with the
 * `content-type` header, and enable public access (r2.dev or custom domain).
 */

const EXTENSIONS: Record<ImageContentType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

const UPLOAD_URL_TTL_SECONDS = 5 * 60;

function getConfig() {
  const config = {
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucket: process.env.R2_BUCKET,
    publicUrl: process.env.R2_PUBLIC_URL?.replace(/\/+$/, ""),
  };

  const missing = Object.entries({
    R2_ACCOUNT_ID: config.accountId,
    R2_ACCESS_KEY_ID: config.accessKeyId,
    R2_SECRET_ACCESS_KEY: config.secretAccessKey,
    R2_BUCKET: config.bucket,
    R2_PUBLIC_URL: config.publicUrl,
  })
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length) throw new Error(`Cloudflare R2 is not configured. Missing: ${missing.join(", ")}`);

  return config as { [K in keyof typeof config]: string };
}

let client: S3Client | null = null;

function getClient(config: ReturnType<typeof getConfig>) {
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    // Newer AWS SDKs add CRC32 checksum headers to every upload by default,
    // which a browser PUT to a presigned URL can't supply. Only send them when required.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
}

/** Public URL prefix of the bucket. */
export function r2UrlPrefix() {
  const publicUrl = process.env.R2_PUBLIC_URL?.replace(/\/+$/, "");
  return publicUrl ? `${publicUrl}/` : null;
}

/** Deletes an uploaded image from the bucket (R2 treats missing keys as deleted). */
export async function deleteR2Image(url: string) {
  const config = getConfig();
  const prefix = `${config.publicUrl}/`;
  if (!url.startsWith(prefix)) throw new Error(`Not an R2 bucket URL: ${url}`);
  const key = decodeURIComponent(url.slice(prefix.length).split(/[?#]/)[0]);
  await getClient(config).send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
}

export const r2Storage: StorageProvider = {
  name: "r2",

  async createUpload({ contentType, size, folder }: CreateUploadInput): Promise<UploadTarget> {
    const config = getConfig();
    const key = `${folder}/${new Date().getUTCFullYear()}/${randomUUID()}.${EXTENSIONS[contentType]}`;

    const command = new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      ContentType: contentType,
      // Signed, so the upload must be exactly this size (enforces the size limit).
      ContentLength: size,
      CacheControl: "public, max-age=31536000, immutable",
    });

    const url = await getSignedUrl(getClient(config), command, {
      expiresIn: UPLOAD_URL_TTL_SECONDS,
      signableHeaders: new Set(["content-type", "content-length"]),
    });

    return {
      provider: "r2",
      url,
      // The browser sets Content-Length itself from the file.
      headers: { "Content-Type": contentType },
      publicUrl: `${config.publicUrl}/${key}`,
    };
  },
};
