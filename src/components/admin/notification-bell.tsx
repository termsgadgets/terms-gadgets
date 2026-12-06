"use client";

import {
  deletePushSubscriptionAction,
  getNotificationsAction,
  markNotificationsReadAction,
  savePushSubscriptionAction,
  sendTestPushAction,
} from "@/app/actions/notifications";
import { isActionError } from "@/lib/actions";
import type { AdminNotificationItem } from "@/lib/types";
import { cn } from "@/lib/utils";
// Renamed: `Notification` is also the browser's notifications API, used below.
import { Box, Calendar, CalendarEdit, Danger, MessageQuestion, Messages2, Notification as BellIcon } from "iconsax-reactjs";
import { BellOff, BellRing, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";

const POLL_MS = 30_000;
const SW_URL = "/admin-sw.js";
// Same scope as the admin web app manifest (public/admin.webmanifest).
const SW_SCOPE = "/admin";

/* ─────────────────────────── Shared state ─────────────────────────── */

export type AdminNotifications = {
  items: AdminNotificationItem[];
  unread: number;
  loaded: boolean;
  refresh: () => void;
  markRead: (id?: string) => void;
};

/**
 * Loads the bell's notifications and keeps them fresh: every 30s while the tab
 * is visible, when the tab regains focus, and right away when a push arrives.
 * Call once (in the admin shell) and pass the result to each bell.
 */
export function useAdminNotifications(enabled: boolean): AdminNotifications {
  const [items, setItems] = useState<AdminNotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(() => {
    getNotificationsAction().then(
      (result) => {
        if (isActionError(result)) return;
        setItems(result.items);
        setUnread(result.unread);
        setLoaded(true);
      },
      () => {
        /* offline: try again on the next tick */
      },
    );
  }, []);

  useEffect(() => {
    if (!enabled) return;
    refresh();
    const tick = () => document.visibilityState === "visible" && refresh();
    const interval = setInterval(tick, POLL_MS);
    const onMessage = (e: MessageEvent) => e.data?.type === "admin-notification" && refresh();

    document.addEventListener("visibilitychange", tick);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, [enabled, refresh]);

  const markRead = useCallback(
    (id?: string) => {
      // Update the UI first, then tell the server.
      setItems((list) => list.map((n) => (!id || n.id === id ? { ...n, read: true } : n)));
      setUnread((n) => (id ? Math.max(0, n - 1) : 0));
      markNotificationsReadAction(id).then(refresh, refresh);
    },
    [refresh],
  );

  return { items, unread, loaded, refresh, markRead };
}

/* ─────────────────────────────── Bell ─────────────────────────────── */

const relativeTime = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function timeAgo(date: string | Date) {
  const seconds = Math.round((new Date(date).getTime() - Date.now()) / 1000);
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of steps) {
    if (Math.abs(seconds) >= size) return relativeTime.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

const ICONS: Record<AdminNotificationItem["type"], { icon: typeof Box; className: string }> = {
  order_placed: { icon: Box, className: "bg-emerald-50 text-emerald-600" },
  low_stock: { icon: Danger, className: "bg-amber-50 text-amber-600" },
  out_of_stock: { icon: Danger, className: "bg-red-50 text-red-600" },
  support_ticket: { icon: MessageQuestion, className: "bg-violet-50 text-violet-600" },
  support_message: { icon: Messages2, className: "bg-sky-50 text-sky-600" },
  booking_request: { icon: Calendar, className: "bg-teal-50 text-teal-600" },
  booking_update: { icon: CalendarEdit, className: "bg-indigo-50 text-indigo-600" },
};

export function NotificationBell({
  state,
  align = "left",
  className,
}: {
  state: AdminNotifications;
  /** Which edge of the bell the panel lines up with. */
  align?: "left" | "right";
  className?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { items, unread, loaded, markRead } = state;

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative grid place-content-center text-font-light-muted transition hover:text-font-light"
      >
        <BellIcon size={20} />
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 grid h-4 min-w-4 place-content-center rounded-full bg-red-500 px-1 text-[10px] leading-none font-medium text-font-light">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className={cn(
            "absolute top-full z-50 mt-3 flex max-h-[min(32rem,80dvh)] w-[min(22rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-stone-200 bg-background text-font shadow-2xl",
            align === "left" ? "left-0" : "right-0",
          )}
        >
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <p className="font-title text-base">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={() => markRead()} className="text-xs font-medium text-secondary hover:underline">
                Mark all as read
              </button>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {!loaded ? (
              <div className="grid place-content-center py-10">
                <Loader2 className="size-5 animate-spin text-stone-400" aria-label="Loading" />
              </div>
            ) : items.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <BellIcon size={28} className="mx-auto text-stone-300" />
                <p className="mt-3 text-sm font-medium">You&apos;re all caught up</p>
                <p className="mt-1 text-xs text-stone-500">New orders, support messages and low-stock alerts will show up here.</p>
              </div>
            ) : (
              <ul className="divide-y divide-stone-100">
                {items.map((n) => {
                  const { icon: Icon, className: iconClass } = ICONS[n.type];
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!n.read) markRead(n.id);
                          setOpen(false);
                          router.push(n.url);
                        }}
                        className={cn("flex w-full gap-3 px-4 py-3 text-left transition hover:bg-stone-50", !n.read && "bg-sky-50/40")}
                      >
                        <span className={cn("grid size-8 shrink-0 place-content-center rounded-full", iconClass)}>
                          <Icon size={16} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cn("block text-sm", !n.read && "font-semibold")}>{n.title}</span>
                          <span className="mt-0.5 block text-xs text-stone-500">{n.message}</span>
                          <span className="mt-1 block text-[11px] text-stone-400">{timeAgo(n.createdAt)}</span>
                        </span>
                        {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-secondary" aria-label="Unread" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <PushSettings />
        </div>
      )}
    </div>
  );
}

/* ───────────────────────────── Push on/off ───────────────────────────── */

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

const noopSubscribe = () => () => {};
const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function base64UrlToUint8Array(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type PushStatus = "checking" | "off" | "on" | "blocked";

function PushSettings() {
  const supported = useSyncExternalStore(noopSubscribe, pushSupported, () => false);
  const [status, setStatus] = useState<PushStatus>("checking");
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, startBusy] = useTransition();

  // Register the service worker and see whether this device is already subscribed.
  useEffect(() => {
    if (!supported) return;
    navigator.serviceWorker
      .register(SW_URL, { scope: SW_SCOPE, updateViaCache: "none" })
      .then((registration) => registration.pushManager.getSubscription())
      .then(
        (subscription) => setStatus(Notification.permission === "denied" ? "blocked" : subscription ? "on" : "off"),
        () => setStatus("off"),
      );
  }, [supported]);

  if (!supported) {
    return (
      <Footer>
        Push notifications aren&apos;t supported in this browser. On iPhone/iPad, add this site to your Home Screen first.
      </Footer>
    );
  }
  if (!VAPID_PUBLIC_KEY) {
    return <Footer>Push notifications aren&apos;t set up yet. Add the VAPID keys to the environment (see .env.example).</Footer>;
  }

  function turnOn() {
    setMessage(null);
    startBusy(async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setStatus(permission === "denied" ? "blocked" : "off");
          return;
        }
        const registration = await navigator.serviceWorker.ready;
        const subscription =
          (await registration.pushManager.getSubscription()) ??
          (await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: base64UrlToUint8Array(VAPID_PUBLIC_KEY!),
          }));
        const result = await savePushSubscriptionAction(subscription.toJSON());
        if (isActionError(result)) {
          await subscription.unsubscribe();
          setMessage({ text: result.error, error: true });
          return;
        }
        setStatus("on");
        setMessage({ text: "Push notifications are on for this device." });
      } catch {
        setMessage({ text: "Couldn't turn on push notifications. Please try again.", error: true });
      }
    });
  }

  function turnOff() {
    setMessage(null);
    startBusy(async () => {
      try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          await deletePushSubscriptionAction(subscription.endpoint);
          await subscription.unsubscribe();
        }
        setStatus("off");
      } catch {
        setMessage({ text: "Couldn't turn off push notifications. Please try again.", error: true });
      }
    });
  }

  function sendTest() {
    setMessage(null);
    startBusy(async () => {
      try {
        const result = await sendTestPushAction();
        setMessage(isActionError(result) ? { text: result.error, error: true } : { text: "Test sent. It should appear in a moment." });
      } catch {
        setMessage({ text: "Couldn't send a test notification.", error: true });
      }
    });
  }

  return (
    <Footer>
      <div className="flex items-center gap-3">
        <span className={cn("grid size-7 shrink-0 place-content-center rounded-full", status === "on" ? "bg-emerald-50 text-emerald-600" : "bg-stone-100 text-stone-500")}>
          {status === "on" ? <BellRing className="size-3.5" /> : <BellOff className="size-3.5" />}
        </span>
        <p className="min-w-0 flex-1 text-xs text-stone-600">
          {status === "on"
            ? "Push notifications on for this device"
            : status === "blocked"
              ? "Notifications are blocked. Allow them in your browser's site settings."
              : "Get notified about new orders, even when this tab is closed."}
        </p>
        {busy || status === "checking" ? (
          <Loader2 className="size-4 animate-spin text-stone-400" aria-label="Working" />
        ) : status === "on" ? (
          <div className="flex shrink-0 gap-2 text-xs font-medium">
            <button type="button" onClick={sendTest} className="text-secondary hover:underline">
              Test
            </button>
            <button type="button" onClick={turnOff} className="text-stone-500 hover:underline">
              Turn off
            </button>
          </div>
        ) : status === "off" ? (
          <button
            type="button"
            onClick={turnOn}
            className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-font-light hover:bg-primary/85"
          >
            Turn on
          </button>
        ) : null}
      </div>
      {message && <p className={cn("mt-2 text-xs", message.error ? "text-red-600" : "text-emerald-700")}>{message.text}</p>}
    </Footer>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  return <div className="border-t border-stone-100 bg-stone-50/60 px-4 py-3 text-xs text-stone-500">{children}</div>;
}
