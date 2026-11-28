'use server';

import { sendError, type ActionError } from "@/lib/actions";
import { verifyUser } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { isPushConfigured, sendAdminPush } from "@/lib/push";
import type { AdminNotificationItem } from "@/lib/types";
import AdminNotification from "@/models/AdminNotification";
import PushSubscription from "@/models/PushSubscription";
import { isValidObjectId, Types } from "mongoose";
import { z } from "zod";

const LIST_LIMIT = 20;

async function requireAdmin() {
  const session = await verifyUser(true);
  return session?.role === "admin" ? session : null;
}

const NO_ACCESS = "You don't have permission to do that.";

type DBNotification = {
  _id: Types.ObjectId;
  type: AdminNotificationItem["type"];
  title: string;
  message: string;
  url: string;
  readBy: Types.ObjectId[];
  createdAt: Date;
};

/* ───────────────────────────────── Bell ───────────────────────────────── */

/** The latest notifications for the bell, plus this admin's unread count. */
export async function getNotificationsAction(): Promise<{ items: AdminNotificationItem[]; unread: number } | ActionError> {
  const session = await requireAdmin();
  if (!session) return sendError(NO_ACCESS);

  try {
    await connectDB();
    const me = new Types.ObjectId(session.userId);
    const [docs, unread] = await Promise.all([
      AdminNotification.find().sort({ createdAt: -1 }).limit(LIST_LIMIT).lean<DBNotification[]>(),
      AdminNotification.countDocuments({ readBy: { $ne: me } }),
    ]);

    return {
      unread,
      items: docs.map((n) => ({
        id: n._id.toString(),
        type: n.type,
        title: n.title,
        message: n.message,
        url: n.url,
        read: n.readBy.some((id) => id.equals(me)),
        createdAt: n.createdAt,
      })),
    };
  } catch (error) {
    console.error("getNotificationsAction failed:", error);
    return sendError("Notifications couldn't be loaded.");
  }
}

/** Marks one notification (or, without an id, all of them) as read for this admin. */
export async function markNotificationsReadAction(notificationId?: string): Promise<{ success: true } | ActionError> {
  const session = await requireAdmin();
  if (!session) return sendError(NO_ACCESS);
  if (notificationId !== undefined && !isValidObjectId(notificationId)) return sendError("Notification not found.");

  try {
    await connectDB();
    const me = new Types.ObjectId(session.userId);
    await AdminNotification.updateMany(
      { ...(notificationId && { _id: notificationId }), readBy: { $ne: me } },
      { $addToSet: { readBy: me } },
    );
    return { success: true };
  } catch (error) {
    console.error("markNotificationsReadAction failed:", error);
    return sendError("Couldn't update notifications.");
  }
}

/* ───────────────────────────── Push devices ───────────────────────────── */

const subscriptionSchema = z.object({
  endpoint: z.url().max(2000).refine((u) => u.startsWith("https://"), "Invalid push endpoint"),
  keys: z.object({ p256dh: z.string().min(1).max(500), auth: z.string().min(1).max(500) }),
});

/** Saves this browser's push subscription for the signed-in admin. */
export async function savePushSubscriptionAction(subscription: unknown): Promise<{ success: true } | ActionError> {
  const session = await requireAdmin();
  if (!session) return sendError(NO_ACCESS);
  if (!isPushConfigured()) return sendError("Push notifications aren't set up on the server yet (VAPID keys missing).");

  const parsed = subscriptionSchema.safeParse(subscription);
  if (!parsed.success) return sendError("This browser returned an invalid push subscription.");

  try {
    await connectDB();
    // One row per device; re-subscribing (or another admin on the same browser) takes it over.
    await PushSubscription.updateOne(
      { endpoint: parsed.data.endpoint },
      { $set: { user: session.userId, keys: parsed.data.keys } },
      { upsert: true },
    );
    return { success: true };
  } catch (error) {
    console.error("savePushSubscriptionAction failed:", error);
    return sendError("Couldn't turn on push notifications. Please try again.");
  }
}

export async function deletePushSubscriptionAction(endpoint: string): Promise<{ success: true } | ActionError> {
  const session = await requireAdmin();
  if (!session) return sendError(NO_ACCESS);
  if (typeof endpoint !== "string" || endpoint.length > 2000) return sendError("Invalid push endpoint.");

  try {
    await connectDB();
    await PushSubscription.deleteOne({ endpoint, user: session.userId });
    return { success: true };
  } catch (error) {
    console.error("deletePushSubscriptionAction failed:", error);
    return sendError("Couldn't turn off push notifications. Please try again.");
  }
}

/** Sends a test push to the signed-in admin's own devices. */
export async function sendTestPushAction(): Promise<{ delivered: number } | ActionError> {
  const session = await requireAdmin();
  if (!session) return sendError(NO_ACCESS);
  if (!isPushConfigured()) return sendError("Push notifications aren't set up on the server yet (VAPID keys missing).");

  const delivered = await sendAdminPush(
    { title: "Notifications are on", body: "You'll get a notification like this when a new order comes in.", url: "/admin/orders", tag: "test" },
    session.userId,
  );
  return delivered > 0 ? { delivered } : sendError("The test notification couldn't be delivered to this device.");
}
