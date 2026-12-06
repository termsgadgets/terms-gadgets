'use server';

import { sendError, type ActionError } from "@/lib/actions";
import { verifyUser } from "@/lib/auth";
import { deleteUnusedImages } from "@/lib/storage/cleanup";
import { getStorage, IMAGE_CONTENT_TYPES, MAX_IMAGE_BYTES, type UploadTarget } from "@/lib/storage";
import type { UploadFolder } from "@/lib/storage/types";
import { parseBody } from "@/lib/validation";
import { after } from "next/server";
import { z } from "zod";

const createUploadSchema = z.object({
  contentType: z.enum(IMAGE_CONTENT_TYPES, { error: "Use a JPG, PNG, WebP or AVIF image" }),
  size: z
    .number()
    .int()
    .positive("The file is empty")
    .max(MAX_IMAGE_BYTES, `Images must be ${MAX_IMAGE_BYTES / 1024 / 1024} MB or smaller`),
  folder: z.enum(["products", "collections", "services"]),
});

/**
 * Admin: returns short-lived instructions for uploading one image directly to
 * storage (Cloudinary in development, R2 in production). Use it through
 * `uploadImage()` in `@/lib/upload-image`.
 */
export async function createImageUploadAction(input: {
  contentType: string;
  size: number;
  folder: UploadFolder;
}): Promise<UploadTarget | ActionError> {
  const session = await verifyUser(true);
  if (!session || session.role !== "admin") return sendError("You don't have permission to upload images.");

  const parsed = parseBody(createUploadSchema, input);
  if ("error" in parsed) return parsed;

  try {
    return await getStorage().createUpload(parsed);
  } catch (error) {
    console.error("createImageUploadAction failed:", error);
    // Configuration errors name the missing env vars; show them to admins in development.
    const detail = process.env.NODE_ENV === "development" && error instanceof Error ? ` (${error.message})` : "";
    return sendError(`Image uploads aren't available right now${detail}.`);
  }
}

const discardSchema = z.array(z.string().max(2000)).max(50);

/**
 * Admin: deletes images that were uploaded in a form but then removed,
 * replaced or cleared before saving. Images still used by any record are kept,
 * so this can't remove anything that's live (see `deleteUnusedImages`).
 */
export async function discardUploadsAction(urls: string[]): Promise<{ success: true } | ActionError> {
  const session = await verifyUser(true);
  if (!session || session.role !== "admin") return sendError("You don't have permission to delete images.");

  const parsed = parseBody(discardSchema, urls);
  if ("error" in parsed) return parsed;

  // Runs after the response, so leaving or clearing a form is never held up.
  after(() => deleteUnusedImages(parsed));
  return { success: true };
}
