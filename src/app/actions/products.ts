'use server';

import { sendError, type ActionError } from "@/lib/actions";
import { verifyUser } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { getStoreProducts, searchStoreProducts } from "@/lib/product";
import { sanitizeDescription } from "@/lib/sanitize";
import { isStorageUrl } from "@/lib/storage";
import { deleteUnusedImages } from "@/lib/storage/cleanup";
import type { DBCollection, DBProduct, Product, ProductFilters, ProductPage, ProductStatus } from "@/lib/types";
import {
  createProductSchema,
  type CreateProductInput,
  cursorSchema,
  draftProductSchema,
  parseBody,
  productFiltersSchema,
  searchQuerySchema,
} from "@/lib/validation";
import Collection from "@/models/Collection";
import Order from "@/models/Order";
import ProductModel from "@/models/Product";
import { isValidObjectId } from "mongoose";
import { updateTag } from "next/cache";
import { after } from "next/server";

/**
 * Storefront product grid (replaces `api.getProducts`).
 * Active products only, filtered, sorted and cursor-paginated.
 * Pass `nextCursor` from the previous page to load the next; `null` for the first page.
 */
export async function getProductsAction(
  filters: ProductFilters,
  cursor: string | null = null,
): Promise<ProductPage | ActionError> {
  const parsedFilters = parseBody(productFiltersSchema, filters);
  if ("error" in parsedFilters) return parsedFilters;

  const parsedCursor = parseBody(cursorSchema, cursor);
  if (parsedCursor !== null && typeof parsedCursor !== "string") return parsedCursor;

  try {
    return await getStoreProducts(parsedFilters, parsedCursor);
  } catch (error) {
    console.error("getProductsAction failed:", error);
    return sendError("Couldn't load products. Please try again.");
  }
}

/**
 * Quick results for the search modal (replaces `api.searchProducts`).
 * Returns up to 6 active products whose title matches. Blank queries return [].
 */
export async function searchProductsAction(query: string): Promise<Product[] | ActionError> {
  const parsed = parseBody(searchQuerySchema, query);
  if (typeof parsed !== "string") return [];

  try {
    return await searchStoreProducts(parsed);
  } catch (error) {
    console.error("searchProductsAction failed:", error);
    return sendError("Search is unavailable right now.");
  }
}

/* ─────────────────────────────── Admin ─────────────────────────────── */

export type ProductMutationResult =
  | ActionError
  | { success: true; product: { id: string; title: string; status: ProductStatus } };

/** Kept for existing imports; same as ProductMutationResult. */
export type CreateProductResult = ProductMutationResult;

async function isAdmin() {
  const session = await verifyUser(true);
  return session?.role === "admin";
}

/**
 * Reads and validates the product form shared by create and edit.
 * Form fields: `title`, `description` (editor HTML), `category`, `price`,
 * `inventory`, `status`, `collections` (repeated slugs), `images` (JSON array
 * of uploaded gallery URLs, first = cover), `variants` (JSON:
 * `[{ id?, mediaUrl, label, price? }]`, mediaUrl from `uploadImage()`).
 * Drafts only need a title; active and inactive products need everything.
 */
function readProductForm(formData: FormData): CreateProductInput | ActionError {
  let variants: unknown;
  let images: unknown;
  try {
    variants = JSON.parse(String(formData.get("variants") || "[]"));
  } catch {
    return sendError("The product options couldn't be read. Please try again.", "variants");
  }
  try {
    images = JSON.parse(String(formData.get("images") || "[]"));
  } catch {
    return sendError("The product images couldn't be read. Please try again.", "images");
  }

  const status = String(formData.get("status") || "draft");
  const isDraft = status === "draft";
  // Drafts treat blank fields as "not set yet" rather than missing.
  const field = (name: string) => {
    const value = String(formData.get(name) ?? "").trim();
    return isDraft && !value ? undefined : value;
  };
  const fields = {
    title: String(formData.get("title") ?? ""),
    description: String(formData.get("description") ?? ""),
    category: field("category"),
    price: field("price"),
    inventory: field("inventory"),
    status,
    collections: formData.getAll("collections").map(String).filter(Boolean),
    images,
    variants,
  };
  const input: CreateProductInput | ActionError = isDraft
    ? parseBody(draftProductSchema, fields)
    : parseBody(createProductSchema, fields);
  if ("error" in input) return input;

  // Drafts may be saved without images; anything shoppers can see needs one.
  if (input.status === "active" && input.images.length === 0 && input.variants.length === 0) {
    return sendError("Add at least one image before making the product active.", "images");
  }
  // Images must have been uploaded through the admin (no arbitrary third-party links).
  if (input.images.some((url) => !isStorageUrl(url))) {
    return sendError("One of the gallery images isn't from our storage. Please upload it again.", "images");
  }
  if (input.variants.some((v) => !isStorageUrl(v.mediaUrl))) {
    return sendError("One of the option images isn't from our storage. Please upload it again.", "variants");
  }
  // With several options the shopper picks one by name, so each needs a name.
  if (input.variants.length > 1 && input.variants.some((v) => !v.label)) {
    return sendError("Give each option a name (e.g. 256GB · Midnight).", "variants");
  }
  return input;
}

/** Field values for the Product model (collections resolved from the database, not the client). */
async function toProductFields(input: CreateProductInput, existingVariantIds: Set<string> = new Set()) {
  const collections = input.collections.length
    ? await Collection.find({ slug: { $in: input.collections } }).select("label slug").lean<DBCollection[]>()
    : [];

  return {
    title: input.title,
    description: sanitizeDescription(input.description),
    // Undefined on drafts saved without them (left out on create, unset on update).
    category: input.category,
    price: input.price,
    inventory: input.inventory,
    status: input.status,
    collections: collections.map((c) => ({ label: c.label, slug: c.slug })),
    images: [...new Set(input.images)],
    variants: input.variants.map((v) => ({
      // Keep the id of options that already exist on this product, so carts and
      // orders that reference them stay valid. Unknown ids are ignored.
      ...(v.id && existingVariantIds.has(v.id) && { _id: v.id }),
      mediaUrl: v.mediaUrl,
      label: v.label || "Default",
      ...(v.price !== undefined && { price: v.price }),
    })),
  };
}

/** Admin: create a product. See `readProductForm` for the fields. */
export async function createProductAction(prevState: unknown, formData: FormData): Promise<ProductMutationResult> {
  if (!(await isAdmin())) return sendError("You don't have permission to create products.");

  const input = readProductForm(formData);
  if ("error" in input) return input;

  try {
    await connectDB();
    const created = await ProductModel.create(await toProductFields(input));

    // Storefront grid, search and price range all read the "products" tag.
    updateTag("products");
    return { success: true, product: { id: String(created._id), title: input.title, status: input.status } };
  } catch (error) {
    console.error("createProductAction failed:", error);
    return sendError("The product couldn't be saved. Please try again.");
  }
}

/** Admin: update a product. Same fields as create, plus `id`. */
export async function updateProductAction(prevState: unknown, formData: FormData): Promise<ProductMutationResult> {
  if (!(await isAdmin())) return sendError("You don't have permission to edit products.");

  const id = String(formData.get("id") ?? "");
  if (!isValidObjectId(id)) return sendError("Product not found.");

  const input = readProductForm(formData);
  if ("error" in input) return input;

  try {
    await connectDB();
    const existing = await ProductModel.findById(id)
      .select("images variants")
      .lean<Pick<DBProduct, "images" | "variants">>();
    if (!existing) return sendError("This product no longer exists.");

    const variantIds = new Set(existing.variants.map((v) => v._id.toString()));
    const fields = await toProductFields(input, variantIds);
    const $unset = Object.fromEntries(
      (["category", "price", "inventory"] as const).filter((k) => fields[k] === undefined).map((k) => [k, 1]),
    );
    const $set = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
    await ProductModel.updateOne(
      { _id: id },
      { $set, ...(Object.keys($unset).length && { $unset }) },
      { runValidators: true },
    );

    // Photos removed or replaced in this edit are deleted from storage.
    const kept = new Set([...fields.images, ...fields.variants.map((v) => v.mediaUrl)]);
    const removed = [...(existing.images ?? []), ...existing.variants.map((v) => v.mediaUrl)].filter((u) => !kept.has(u));
    if (removed.length) after(() => deleteUnusedImages(removed));

    updateTag("products");
    return { success: true, product: { id, title: input.title, status: input.status } };
  } catch (error) {
    console.error("updateProductAction failed:", error);
    return sendError("The changes couldn't be saved. Please try again.");
  }
}

/**
 * Admin: delete a product. Refused while the product is part of an open order
 * (pending/paid/processing), because fulfilling or cancelling that order
 * adjusts its stock. Set it to Inactive instead to hide it from the store.
 */
export async function deleteProductAction(productId: string): Promise<{ success: true } | ActionError> {
  if (!(await isAdmin())) return sendError("You don't have permission to delete products.");
  if (!isValidObjectId(productId)) return sendError("Product not found.");

  try {
    await connectDB();

    const openOrders = await Order.countDocuments({
      "items.product": productId,
      status: { $in: ["pending", "paid", "processing"] },
    });
    if (openOrders > 0) {
      return sendError(
        `This product is in ${openOrders} open order${openOrders === 1 ? "" : "s"}. Set it to Inactive to hide it instead, or finish those orders first.`,
      );
    }

    const deleted = await ProductModel.findByIdAndDelete(productId).lean<DBProduct>();
    if (!deleted) return sendError("This product no longer exists.");

    // Its photos go too, unless a past order (or another record) still shows them.
    after(() => deleteUnusedImages([...(deleted.images ?? []), ...deleted.variants.map((v) => v.mediaUrl)]));

    // Past orders keep their own copy of the title, image link and price.
    updateTag("products");
    return { success: true };
  } catch (error) {
    console.error("deleteProductAction failed:", error);
    return sendError("The product couldn't be deleted. Please try again.");
  }
}
