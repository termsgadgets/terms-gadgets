'use server';

import { sendError, type ActionError } from "@/lib/actions";
import { verifyUser } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { isStorageUrl } from "@/lib/storage";
import { deleteUnusedImages } from "@/lib/storage/cleanup";
import { createCollectionSchema, parseBody } from "@/lib/validation";
import Collection from "@/models/Collection";
import Product from "@/models/Product";
import { isValidObjectId } from "mongoose";
import { updateTag } from "next/cache";
import { after } from "next/server";

async function requireAdmin() {
  const session = await verifyUser(true);
  return session?.role === "admin" ? session : null;
}

const isDuplicateKey = (error: unknown) =>
  !!error && typeof error === "object" && "code" in error && error.code === 11000;

/**
 * Admin: create a collection.
 * Form fields: `label`, `slug`, `mediaUrl` (optional, an uploaded image URL).
 */
export async function createCollectionAction(
  prevState: unknown,
  formData: FormData,
): Promise<{ success: true; collection: { label: string; slug: string } } | ActionError> {
  if (!(await requireAdmin())) return sendError("You don't have permission to create collections.");

  const input = parseBody(createCollectionSchema, {
    label: String(formData.get("label") ?? ""),
    slug: String(formData.get("slug") ?? ""),
    mediaUrl: String(formData.get("mediaUrl") ?? ""),
  });
  if ("error" in input) return input;

  if (input.mediaUrl && !isStorageUrl(input.mediaUrl)) {
    return sendError("Upload the image again — that file isn't from our storage.", "mediaUrl");
  }

  try {
    await connectDB();
    if (await Collection.exists({ slug: input.slug })) {
      return sendError("A collection with this slug already exists.", "slug");
    }

    await Collection.create(input);
    // Storefront filters + hero list, admin product form and this page.
    updateTag("collections");

    return { success: true, collection: { label: input.label, slug: input.slug } };
  } catch (error) {
    if (isDuplicateKey(error)) return sendError("A collection with this slug already exists.", "slug");
    console.error("createCollectionAction failed:", error);
    return sendError("The collection couldn't be saved. Please try again.");
  }
}

/**
 * Admin: edit a collection. Same fields as create, plus `id`.
 * Products store a copy of the label/slug, so a rename or new slug is applied
 * to every product in the collection as well.
 */
export async function updateCollectionAction(
  prevState: unknown,
  formData: FormData,
): Promise<{ success: true; collection: { label: string; slug: string } } | ActionError> {
  if (!(await requireAdmin())) return sendError("You don't have permission to edit collections.");

  const id = String(formData.get("id") ?? "");
  if (!isValidObjectId(id)) return sendError("Collection not found.");

  const input = parseBody(createCollectionSchema, {
    label: String(formData.get("label") ?? ""),
    slug: String(formData.get("slug") ?? ""),
    mediaUrl: String(formData.get("mediaUrl") ?? ""),
  });
  if ("error" in input) return input;

  if (input.mediaUrl && !isStorageUrl(input.mediaUrl)) {
    return sendError("Upload the image again — that file isn't from our storage.", "mediaUrl");
  }

  try {
    await connectDB();
    const existing = await Collection.findById(id).lean<{ label: string; slug: string; mediaUrl?: string }>();
    if (!existing) return sendError("This collection no longer exists.");

    if (input.slug !== existing.slug && (await Collection.exists({ slug: input.slug, _id: { $ne: id } }))) {
      return sendError("A collection with this slug already exists.", "slug");
    }

    await Collection.updateOne(
      { _id: id },
      input.mediaUrl
        ? { $set: { label: input.label, slug: input.slug, mediaUrl: input.mediaUrl } }
        : { $set: { label: input.label, slug: input.slug }, $unset: { mediaUrl: 1 } },
    );

    // A removed or replaced image is deleted from storage.
    if (existing.mediaUrl && existing.mediaUrl !== input.mediaUrl) {
      const old = existing.mediaUrl;
      after(() => deleteUnusedImages([old]));
    }

    const renamed = input.label !== existing.label || input.slug !== existing.slug;
    if (renamed) {
      await Product.updateMany(
        { "collections.slug": existing.slug },
        { $set: { "collections.$[c].label": input.label, "collections.$[c].slug": input.slug } },
        { arrayFilters: [{ "c.slug": existing.slug }] },
      );
      updateTag("products");
    }

    updateTag("collections");
    return { success: true, collection: { label: input.label, slug: input.slug } };
  } catch (error) {
    if (isDuplicateKey(error)) return sendError("A collection with this slug already exists.", "slug");
    console.error("updateCollectionAction failed:", error);
    return sendError("The collection couldn't be saved. Please try again.");
  }
}

/**
 * Admin: delete a collection and remove it from every product that uses it
 * (products store a copy of the label/slug).
 */
export async function deleteCollectionAction(collectionId: string): Promise<{ success: true } | ActionError> {
  if (!(await requireAdmin())) return sendError("You don't have permission to delete collections.");
  if (!isValidObjectId(collectionId)) return sendError("Collection not found.");

  try {
    await connectDB();
    const deleted = await Collection.findByIdAndDelete(collectionId).lean<{ slug: string; mediaUrl?: string }>();
    if (!deleted) return sendError("Collection not found.");

    await Product.updateMany({ "collections.slug": deleted.slug }, { $pull: { collections: { slug: deleted.slug } } });
    if (deleted.mediaUrl) after(() => deleteUnusedImages([deleted.mediaUrl]));

    updateTag("collections");
    updateTag("products");
    return { success: true };
  } catch (error) {
    console.error("deleteCollectionAction failed:", error);
    return sendError("The collection couldn't be deleted. Please try again.");
  }
}
