import "server-only";
import { cacheTag } from "next/cache";
import { verifyUser } from "./auth";
import { connectDB } from "./mongodb";
import { toCollection } from "./product";
import type { Collection, DBCollection } from "./types";
import CollectionModel from "@/models/Collection";
import ProductModel from "@/models/Product";
import { isValidObjectId } from "mongoose";

export type AdminCollection = Collection & { productCount: number };

/** Admin: every collection with how many products use it (collections are few, so no paging here). */
export async function getAdminCollections(): Promise<AdminCollection[] | null> {
  'use cache: private';
  cacheTag('collections');
  cacheTag('products');

  const session = await verifyUser(true);
  if (!session || session.role !== 'admin') return null;

  await connectDB();
  const [collections, counts] = await Promise.all([
    CollectionModel.find().sort({ createdAt: -1 }).lean<DBCollection[]>(),
    ProductModel.aggregate<{ _id: string; n: number }>([
      { $unwind: '$collections' },
      { $group: { _id: '$collections.slug', n: { $sum: 1 } } },
    ]),
  ]);

  const bySlug = new Map(counts.map((c) => [c._id, c.n]));
  return collections.map((c) => ({ ...toCollection(c), productCount: bySlug.get(c.slug) ?? 0 }));
}

/** Admin: one collection by id with its product count, or null. */
export async function getAdminCollection(id: string): Promise<AdminCollection | null> {
  'use cache: private';
  cacheTag('collections');
  cacheTag('products');

  const session = await verifyUser(true);
  if (!session || session.role !== 'admin' || !isValidObjectId(id)) return null;

  await connectDB();
  const collection = await CollectionModel.findById(id).lean<DBCollection>();
  if (!collection) return null;

  const productCount = await ProductModel.countDocuments({ 'collections.slug': collection.slug });
  return { ...toCollection(collection), productCount };
}
