'use server';

import { sendError, type ActionError } from "@/lib/actions";
import { verifyUser } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { toOrder } from "@/lib/order";
import { toProduct } from "@/lib/product";
import type { DBOrder, DBProduct, DBUser, Order as OrderType, Product as ProductType, SavedAddress } from "@/lib/types";
import { parseBody, savedAddressSchema, type SavedAddressInput } from "@/lib/validation";
import Order from "@/models/Order";
import Product from "@/models/Product";
import User from "@/models/User";
import { isValidObjectId } from "mongoose";

const MAX_ADDRESSES = 10;
const MAX_WISHLIST = 100;
const ORDER_HISTORY_LIMIT = 50;

/* Every action here works on the signed-in user's own data only. */
async function currentUserId() {
  const session = await verifyUser(true);
  return session?.userId ?? null;
}

const SIGN_IN = "Please sign in to continue.";

/* ─────────────────────────────── Orders ─────────────────────────────── */

/** The signed-in customer's orders, newest first. */
export async function getMyOrdersAction(): Promise<OrderType[] | ActionError> {
  const userId = await currentUserId();
  if (!userId) return sendError(SIGN_IN, "auth");

  try {
    await connectDB();
    const docs = await Order.find({ user: userId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(ORDER_HISTORY_LIMIT)
      .lean<DBOrder[]>();
    return docs.map(toOrder);
  } catch (error) {
    console.error("getMyOrdersAction failed:", error);
    return sendError("Your orders couldn't be loaded. Please try again.");
  }
}

/* ────────────────────────────── Addresses ────────────────────────────── */

type DBAddress = NonNullable<DBUser["addresses"]>[number];

const toAddress = (a: DBAddress): SavedAddress => ({
  id: a._id.toString(),
  name: a.name,
  phone: a.phone,
  address: a.address,
  city: a.city,
  region: a.region,
  isDefault: !!a.isDefault,
});

/** Default address first, then in the order they were added. */
const toAddressList = (addresses: DBAddress[] = []) =>
  addresses.map(toAddress).sort((a, b) => Number(b.isDefault) - Number(a.isDefault));

export async function getAddressesAction(): Promise<SavedAddress[] | ActionError> {
  const userId = await currentUserId();
  if (!userId) return sendError(SIGN_IN, "auth");

  try {
    await connectDB();
    const user = await User.findById(userId).select("addresses").lean<Pick<DBUser, "addresses">>();
    if (!user) return sendError(SIGN_IN, "auth");
    return toAddressList(user.addresses);
  } catch (error) {
    console.error("getAddressesAction failed:", error);
    return sendError("Your addresses couldn't be loaded. Please try again.");
  }
}

/**
 * Adds an address, or updates it when `id` is given. The first address, or one
 * saved with `isDefault`, becomes the default. Returns the updated list.
 */
export async function saveAddressAction(payload: SavedAddressInput): Promise<SavedAddress[] | ActionError> {
  const userId = await currentUserId();
  if (!userId) return sendError(SIGN_IN, "auth");

  const input = parseBody(savedAddressSchema, payload);
  if ("error" in input) return input;

  try {
    await connectDB();
    const user = await User.findById(userId).select("addresses");
    if (!user) return sendError(SIGN_IN, "auth");

    const addresses = user.addresses as unknown as (DBAddress & { set: (v: object) => void })[];
    const { id, ...fields } = input;

    if (id) {
      const existing = addresses.find((a) => a._id.toString() === id);
      if (!existing) return sendError("This address no longer exists.");
      // An address that is already the default stays the default.
      existing.set({ ...fields, isDefault: fields.isDefault || existing.isDefault });
    } else {
      if (addresses.length >= MAX_ADDRESSES) {
        return sendError(`You can save up to ${MAX_ADDRESSES} addresses. Remove one to add another.`);
      }
      user.addresses.push({ ...fields, isDefault: fields.isDefault || addresses.length === 0 });
    }

    // Only one default: the one just saved wins.
    if (fields.isDefault) {
      const savedId = id ?? addresses[addresses.length - 1]._id.toString();
      for (const a of addresses) a.isDefault = a._id.toString() === savedId;
    }

    await user.save();
    return toAddressList(user.toObject().addresses);
  } catch (error) {
    console.error("saveAddressAction failed:", error);
    return sendError("The address couldn't be saved. Please try again.");
  }
}

export async function setDefaultAddressAction(addressId: string): Promise<SavedAddress[] | ActionError> {
  const userId = await currentUserId();
  if (!userId) return sendError(SIGN_IN, "auth");
  if (!isValidObjectId(addressId)) return sendError("This address no longer exists.");

  try {
    await connectDB();
    const user = await User.findById(userId).select("addresses");
    if (!user) return sendError(SIGN_IN, "auth");

    const addresses = user.addresses as unknown as DBAddress[];
    if (!addresses.some((a) => a._id.toString() === addressId)) return sendError("This address no longer exists.");
    for (const a of addresses) a.isDefault = a._id.toString() === addressId;

    await user.save();
    return toAddressList(user.toObject().addresses);
  } catch (error) {
    console.error("setDefaultAddressAction failed:", error);
    return sendError("The default address couldn't be changed. Please try again.");
  }
}

export async function deleteAddressAction(addressId: string): Promise<SavedAddress[] | ActionError> {
  const userId = await currentUserId();
  if (!userId) return sendError(SIGN_IN, "auth");
  if (!isValidObjectId(addressId)) return sendError("This address no longer exists.");

  try {
    await connectDB();
    const user = await User.findById(userId).select("addresses");
    if (!user) return sendError(SIGN_IN, "auth");

    const addresses = user.addresses as unknown as DBAddress[];
    const removed = addresses.find((a) => a._id.toString() === addressId);
    if (removed) {
      user.addresses.pull({ _id: addressId });
      // Keep a default while any address is left.
      const left = user.addresses as unknown as DBAddress[];
      if (removed.isDefault && left.length > 0) left[0].isDefault = true;
      await user.save();
    }
    return toAddressList(user.toObject().addresses);
  } catch (error) {
    console.error("deleteAddressAction failed:", error);
    return sendError("The address couldn't be removed. Please try again.");
  }
}

/* ────────────────────────────── Wishlist ────────────────────────────── */

/** Ids of the saved products, used to fill in the heart buttons. */
export async function getWishlistIdsAction(): Promise<string[] | ActionError> {
  const userId = await currentUserId();
  if (!userId) return sendError(SIGN_IN, "auth");

  try {
    await connectDB();
    const user = await User.findById(userId).select("wishlist").lean<Pick<DBUser, "wishlist">>();
    return (user?.wishlist ?? []).map(String);
  } catch (error) {
    console.error("getWishlistIdsAction failed:", error);
    return sendError("Your wishlist couldn't be loaded.");
  }
}

/** Saved products that are still for sale, most recently saved first. */
export async function getWishlistAction(): Promise<ProductType[] | ActionError> {
  const userId = await currentUserId();
  if (!userId) return sendError(SIGN_IN, "auth");

  try {
    await connectDB();
    const user = await User.findById(userId).select("wishlist").lean<Pick<DBUser, "wishlist">>();
    const ids = (user?.wishlist ?? []).map(String);
    if (ids.length === 0) return [];

    const docs = await Product.find({ _id: { $in: ids }, status: "active" }).lean<DBProduct[]>();
    const byId = new Map(docs.map((d) => [d._id.toString(), d]));
    return [...ids]
      .reverse()
      .flatMap((id) => {
        const doc = byId.get(id);
        return doc ? [toProduct(doc)] : [];
      });
  } catch (error) {
    console.error("getWishlistAction failed:", error);
    return sendError("Your wishlist couldn't be loaded. Please try again.");
  }
}

/** Saves (`saved: true`) or removes a product. Returns the updated ids. */
export async function setWishlistAction(productId: string, saved: boolean): Promise<string[] | ActionError> {
  const userId = await currentUserId();
  if (!userId) return sendError("Sign in to save items to your wishlist.", "auth");
  if (!isValidObjectId(productId)) return sendError("Product not found.");

  try {
    await connectDB();

    if (saved) {
      if (!(await Product.exists({ _id: productId, status: "active" }))) {
        return sendError("This product is no longer available.");
      }
      // Pull then push moves an already-saved item to the end (most recent).
      await User.updateOne({ _id: userId }, { $pull: { wishlist: productId } });
      const result = await User.updateOne(
        { _id: userId, [`wishlist.${MAX_WISHLIST - 1}`]: { $exists: false } },
        { $push: { wishlist: productId } },
      );
      if (result.matchedCount === 0) {
        return sendError(`Your wishlist is full (${MAX_WISHLIST} items). Remove something to save this.`);
      }
    } else {
      await User.updateOne({ _id: userId }, { $pull: { wishlist: productId } });
    }

    const user = await User.findById(userId).select("wishlist").lean<Pick<DBUser, "wishlist">>();
    return (user?.wishlist ?? []).map(String);
  } catch (error) {
    console.error("setWishlistAction failed:", error);
    return sendError("Your wishlist couldn't be updated. Please try again.");
  }
}
