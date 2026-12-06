import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { isValidObjectId } from "mongoose";
import { verifyUser } from "./auth";
import { connectDB } from "./mongodb";
import type { DBService, Service } from "./types";
import ServiceModel from "@/models/Service";

export function toService(doc: DBService): Service {
  return {
    id: doc._id.toString(),
    title: doc.title,
    description: doc.description ?? "",
    price: doc.price,
    priceFrom: !!doc.priceFrom,
    ...(doc.duration && { duration: doc.duration }),
    ...(doc.mediaUrl && { mediaUrl: doc.mediaUrl }),
    modes: doc.modes?.length ? [...doc.modes] : ["office"],
    status: doc.status,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/** Storefront: services customers can book, in the order they were added. Cached until a service changes. */
export async function getActiveServices(): Promise<Service[]> {
  'use cache';
  cacheTag('services');
  cacheLife('max');

  try {
    await connectDB();
    const docs = await ServiceModel.find({ status: "active" }).sort({ createdAt: 1, _id: 1 }).lean<DBService[]>();
    return docs.map(toService);
  } catch (error) {
    // The shop still works without the services section.
    console.error("getActiveServices failed:", error);
    return [];
  }
}

/** Admin: every service, newest first (services are few, so no paging). */
export async function getAdminServices(): Promise<Service[] | null> {
  'use cache: private';
  cacheTag('services');

  const session = await verifyUser(true);
  if (!session || session.role !== 'admin') return null;

  await connectDB();
  const docs = await ServiceModel.find().sort({ createdAt: -1, _id: -1 }).lean<DBService[]>();
  return docs.map(toService);
}

/** Admin: one service by id, or null. */
export async function getAdminService(id: string): Promise<Service | null> {
  'use cache: private';
  cacheTag('services');

  const session = await verifyUser(true);
  if (!session || session.role !== 'admin' || !isValidObjectId(id)) return null;

  await connectDB();
  const doc = await ServiceModel.findById(id).lean<DBService>();
  return doc ? toService(doc) : null;
}
