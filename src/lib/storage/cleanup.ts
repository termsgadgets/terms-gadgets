import "server-only";
import { connectDB } from "@/lib/mongodb";
import Collection from "@/models/Collection";
import Order from "@/models/Order";
import Product from "@/models/Product";
import Service from "@/models/Service";
import { deleteStoredImage, isStorageUrl } from "./index";

/**
 * Deletes images from storage (Cloudinary and/or R2) once nothing uses them.
 *
 * An image is kept while any product (gallery or option photo), collection,
 * service or past order still points at it: orders keep a copy of the photo
 * the customer bought, and the same file can be reused across records.
 * URLs that aren't from our storage are skipped. Never throws: failures are
 * logged, and the worst case is a file left behind in storage.
 */
export async function deleteUnusedImages(urls: Iterable<string | null | undefined>) {
  const candidates = [...new Set([...urls].filter((u): u is string => !!u && isStorageUrl(u)))];
  if (!candidates.length) return;

  try {
    await connectDB();
    const inUse = (
      await Promise.all([
        Product.distinct("images", { images: { $in: candidates } }),
        Product.distinct("variants.mediaUrl", { "variants.mediaUrl": { $in: candidates } }),
        Collection.distinct("mediaUrl", { mediaUrl: { $in: candidates } }),
        Service.distinct("mediaUrl", { mediaUrl: { $in: candidates } }),
        Order.distinct("items.mediaUrl", { "items.mediaUrl": { $in: candidates } }),
      ])
    ).flat() as string[];
    const used = new Set(inUse);

    const results = await Promise.allSettled(candidates.filter((u) => !used.has(u)).map((u) => deleteStoredImage(u)));
    for (const r of results) if (r.status === "rejected") console.error("Image cleanup failed:", r.reason);
  } catch (error) {
    console.error("deleteUnusedImages failed:", error);
  }
}
