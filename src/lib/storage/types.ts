/** Image types accepted for upload (also enforced by the upload action). */
export const IMAGE_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export type ImageContentType = (typeof IMAGE_CONTENT_TYPES)[number];

/** 5 MB — plenty for product photos. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type UploadFolder = "products" | "collections" | "services";

/**
 * Instructions the browser follows to upload a file directly to storage
 * (the file never passes through our server).
 */
export type UploadTarget =
  | {
      provider: "cloudinary";
      /** POST a multipart form: `fields` + the file as `file`. The JSON response has `secure_url`. */
      url: string;
      fields: Record<string, string>;
    }
  | {
      provider: "r2";
      /** PUT the raw file with exactly these headers. */
      url: string;
      headers: Record<string, string>;
      /** Where the file is served from once uploaded. */
      publicUrl: string;
    };

export type CreateUploadInput = {
  contentType: ImageContentType;
  size: number;
  folder: UploadFolder;
};

export interface StorageProvider {
  readonly name: "cloudinary" | "r2";
  createUpload(input: CreateUploadInput): Promise<UploadTarget>;
}
