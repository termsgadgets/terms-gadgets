import { cacheLife, cacheTag } from "next/cache";
import { connectDB } from "./mongodb";
import Product from "@/models/Product";
import {
  Collection as CollectionType,
  DBCollection,
  DBProduct,
  FilterOptions,
  Product as ProductType,
  ProductFilters,
  ProductPage,
  ProductStatus,
  SortOption,
} from "./types";
import mongoose from "mongoose";
import { verifyUser } from "./auth";
import Collection from "@/models/Collection";
import { PRODUCT_CATEGORIES, PRODUCTS_PAGE_SIZE } from "./constants";
import { adminPriceRange, customerPrice } from "./utils";

type Filter = Record<string, unknown>;

export function toProduct(product: DBProduct): ProductType {
  return {
    id: product._id.toString(),
    category: product.category ?? null,
    // Map subdocuments explicitly: lean() returns ObjectIds, which can't be sent to the client.
    collections: (product.collections ?? []).map((c) => ({ label: c.label, slug: c.slug })),
    description: product.description,
    inventory: product.inventory ?? 0,
    price: product.price ?? 0,
    title: product.title,
    images: product.images ?? [],
    variants: (product.variants ?? []).map((v) => ({
      id: v._id.toString(),
      label: v.label,
      mediaUrl: v.mediaUrl,
      ...(v.price != null && { price: v.price }),
    })),
    status: product.status,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt
  }
}

export function toCollection(collection: DBCollection): CollectionType {
  return {
    createdAt: collection.createdAt,
    id: collection._id.toString(),
    label: collection.label,
    slug: collection.slug,
    updatedAt: collection.updatedAt,
    mediaUrl: collection.mediaUrl
  }
}

export type AdminProductsPage = {
  rows: ProductType[];
  total: number;
  counts: Partial<Record<ProductStatus, number>>;
};

/**
 * Admin product list: every status, newest first, page-numbered, with an
 * optional status filter and title search. Admin-only.
 */
export async function getAdminProducts({
  page,
  pageSize,
  status,
  query,
}: {
  page: number;
  pageSize: number;
  status?: ProductStatus;
  query?: string;
}): Promise<AdminProductsPage | null> {
  'use cache: private';
  cacheTag('products');

  const session = await verifyUser(true);
  if (!session || session.role !== 'admin') return null;

  await connectDB();

  const filter: Filter = {};
  if (status) filter.status = status;
  const q = query?.trim();
  if (q) filter.title = { $regex: escapeRegex(q), $options: 'i' };

  const [docs, total, grouped] = await Promise.all([
    Product.find(filter)
      .sort({ createdAt: -1, _id: 1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean<DBProduct[]>(),
    Product.countDocuments(filter),
    Product.aggregate<{ _id: ProductStatus; n: number }>([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);

  return {
    rows: docs.map(toProduct),
    total,
    counts: Object.fromEntries(grouped.map((g) => [g._id, g.n])),
  };
}

export async function getCollections() {
  'use cache: private';
  cacheTag('collections');

  try {
    const session = await verifyUser();
    if (!session || session.role !== 'admin') return null;

    await connectDB();

    const collections = await Collection.find().lean<DBCollection[]>();

    return collections.map((c) => toCollection(c));
  } catch {
    return null;
  }
}

/* ───────────────────────────── Storefront ───────────────────────────── */

type Direction = 1 | -1;

/**
 * Keyset sort definitions. The `_id` tie-breaker keeps pagination stable when
 * two products share a sort value. Directions match the indexes in models/Product.ts.
 */
const STORE_SORTS: Record<SortOption, { field: "createdAt" | "price"; dir: Direction; idDir: Direction }> = {
  // No "featured" flag exists on products yet, so featured falls back to newest.
  featured: { field: "createdAt", dir: -1, idDir: 1 },
  newest: { field: "createdAt", dir: -1, idDir: 1 },
  "price-asc": { field: "price", dir: 1, idDir: 1 },
  "price-desc": { field: "price", dir: -1, idDir: -1 },
};

type StoreCursor = { s: SortOption; v: string | number; id: string };

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function encodeStoreCursor(payload: StoreCursor) {
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function decodeStoreCursor(cursor: string, sort: SortOption) {
  const decoded = JSON.parse(Buffer.from(cursor, "base64url").toString("utf-8")) as StoreCursor;
  const { field } = STORE_SORTS[sort];

  // A cursor is only valid for the sort it was created with.
  if (decoded.s !== sort || !mongoose.Types.ObjectId.isValid(decoded.id)) {
    throw new Error("Invalid cursor");
  }

  const value = field === "createdAt" ? new Date(String(decoded.v)) : Number(decoded.v);
  if (value instanceof Date ? isNaN(value.getTime()) : !Number.isFinite(value)) {
    throw new Error("Invalid cursor");
  }

  return { value, id: new mongoose.Types.ObjectId(decoded.id) };
}

function buildStoreBaseQuery(filters: ProductFilters): Filter {
  const query: Filter = { status: "active" };

  const q = filters.query.trim();
  if (q) query.title = { $regex: escapeRegex(q), $options: "i" };
  if (filters.categories.length) query.category = { $in: filters.categories };
  if (filters.collections.length) query["collections.slug"] = { $in: filters.collections };
  // The filter uses storefront prices (admin price + half VAT, rounded to ₦50);
  // the database stores admin prices, so convert the range back.
  const { from, below } = adminPriceRange(filters.minPrice, filters.maxPrice);
  query.price = { $gte: from, $lt: below };

  return query;
}

/**
 * Storefront product list: active products only, filtered, sorted and
 * cursor-paginated. Public data, so it uses the shared cache.
 * Call `updateTag('products')` after any product mutation.
 */
export async function getStoreProducts(
  filters: ProductFilters,
  cursor: string | null,
  limit: number = PRODUCTS_PAGE_SIZE,
): Promise<ProductPage> {
  'use cache';
  cacheTag('products');
  cacheLife('minutes');

  await connectDB();

  const { field, dir, idDir } = STORE_SORTS[filters.sort];
  const baseQuery = buildStoreBaseQuery(filters);

  let query: Filter = baseQuery;
  if (cursor) {
    const { value, id } = decodeStoreCursor(cursor, filters.sort);
    const op = (d: Direction) => (d === 1 ? "$gt" : "$lt");
    query = {
      $and: [
        baseQuery,
        { $or: [{ [field]: { [op(dir)]: value } }, { [field]: value, _id: { [op(idDir)]: id } }] },
      ],
    };
  }

  const [docs, total] = await Promise.all([
    Product.find(query).sort({ [field]: dir, _id: idDir }).limit(limit + 1).lean<DBProduct[]>(),
    Product.countDocuments(baseQuery),
  ]);

  let nextCursor: string | null = null;
  if (docs.length > limit) {
    docs.pop();
    const last = docs[docs.length - 1];
    nextCursor = encodeStoreCursor({
      s: filters.sort,
      v: field === "createdAt" ? last.createdAt.toISOString() : (last.price ?? 0),
      id: last._id.toString(),
    });
  }

  return { items: docs.map(toProduct), nextCursor, total };
}

/** Quick search for the storefront search modal (active products only). */
export async function searchStoreProducts(query: string, limit = 6): Promise<ProductType[]> {
  'use cache';
  cacheTag('products');
  cacheLife('minutes');

  await connectDB();

  const docs = await Product.find({
    status: "active",
    title: { $regex: escapeRegex(query.trim()), $options: "i" },
  })
    .sort({ createdAt: -1, _id: 1 })
    .limit(limit)
    .lean<DBProduct[]>();

  return docs.map(toProduct);
}

/**
 * Filter sidebar options. Nothing is stored for this: categories come from the
 * constant that also drives the schema enum, collections from the Collection
 * model, and the price range is computed from active products.
 */
export async function getStoreFilterOptions(): Promise<FilterOptions> {
  'use cache';
  cacheTag('collections');
  cacheTag('products');
  cacheLife('minutes');

  await connectDB();

  const [collections, [range]] = await Promise.all([
    Collection.find().sort({ label: 1 }).lean<DBCollection[]>(),
    Product.aggregate<{ min: number; max: number }>([
      { $match: { status: "active" } },
      { $group: { _id: null, min: { $min: "$price" }, max: { $max: "$price" } } },
    ]),
  ]);

  return {
    categories: PRODUCT_CATEGORIES.map((c) => ({ id: c.id, name: c.name })),
    collections: collections.map((c) => ({ id: c.slug, name: c.label })),
    // In storefront prices, matching what the product cards show.
    priceRange: { min: customerPrice(range?.min ?? 0), max: customerPrice(range?.max ?? 0) },
  };
}

/** Admin: one product by id (any status), or null if missing / not an admin. */
export async function getAdminProduct(id: string): Promise<ProductType | null> {
  'use cache: private';
  cacheTag('products');

  const session = await verifyUser(true);
  if (!session || session.role !== 'admin' || !mongoose.Types.ObjectId.isValid(id)) return null;

  await connectDB();
  const product = await Product.findById(id).lean<DBProduct>();
  return product ? toProduct(product) : null;
}
