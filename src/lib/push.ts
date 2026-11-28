import "server-only";
import webpush from "web-push";
import { connectDB } from "./mongodb";
import PushSubscription from "@/models/PushSubscription";

/**
 * Web Push to admins' devices.
 *
 * Needs VAPID keys (generate once with `npx web-push generate-vapid-keys`):
 *   NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT
 *   (a "mailto:" address or your site URL, so push services can contact you).
 * Without them push is skipped; the bell still works.
 */

export type PushPayload = { title: string; body: string; url: string; tag?: string };

let configured: boolean | null = null;

export function isPushConfigured() {
  if (configured !== null) return configured;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return (configured = false);
  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", publicKey, privateKey);
    return (configured = true);
  } catch (error) {
    console.error("Web push: invalid VAPID keys:", error);
    return (configured = false);
  }
}

type StoredSubscription = { _id: unknown; endpoint: string; keys: { p256dh: string; auth: string } };

/**
 * Sends to every subscribed admin device (or only `onlyUserId`'s devices).
 * Never throws; expired subscriptions are removed. Resolves to the number delivered.
 */
export async function sendAdminPush(payload: PushPayload, onlyUserId?: string): Promise<number> {
  if (!isPushConfigured()) return 0;

  try {
    await connectDB();
    const subscriptions = await PushSubscription.find(onlyUserId ? { user: onlyUserId } : {})
      .select("endpoint keys")
      .lean<StoredSubscription[]>();
    const body = JSON.stringify(payload);

    const results = await Promise.allSettled(
      subscriptions.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, body, { TTL: 60 * 60 * 24 })),
    );

    // 404/410: the browser dropped the subscription (permission revoked, data cleared…).
    const gone = subscriptions.filter((_, i) => {
      const r = results[i];
      return r.status === "rejected" && [404, 410].includes((r.reason as { statusCode?: number })?.statusCode ?? 0);
    });
    if (gone.length) await PushSubscription.deleteMany({ _id: { $in: gone.map((s) => s._id) } });

    const failed = results.filter((r) => r.status === "rejected").length - gone.length;
    if (failed > 0) console.error(`Web push: ${failed} notification(s) failed to send.`);
    return results.filter((r) => r.status === "fulfilled").length;
  } catch (error) {
    console.error("sendAdminPush failed:", error);
    return 0;
  }
}
