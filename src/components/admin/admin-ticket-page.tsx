"use client";

import { getAdminTicketAction, markTicketReadAction, replyAsAdminAction, setTicketStatusAction } from "@/app/actions/support";
import { isActionError } from "@/lib/actions";
import { SUPPORT_LIMITS, SUPPORT_TOPICS } from "@/lib/constants";
import type { SupportTicket } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";
import { CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { StatusPill } from "./data-table";
import { ADMIN_TICKET_STATUS_LABELS } from "./admin-support-page";

/** How often an open, visible conversation checks for new customer messages. */
const POLL_MS = 5_000;

/** Cheap fingerprint of what's shown, so identical poll results don't re-render. */
const versionOf = (t: SupportTicket) => `${t.status}|${t.unread}|${t.messages.length}|${t.messages.at(-1)?.id ?? ""}`;

const dateTime = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const topicLabel = (id: string) => SUPPORT_TOPICS.find((t) => t.id === id)?.label ?? "Other";

export default function AdminTicketPage({ ticket: initialTicket }: { ticket: SupportTicket }) {
  // The page keeps its own copy and updates it live (see `load` below).
  const [ticket, setTicket] = useState(initialTicket);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  const ticketId = initialTicket.id;
  // One request at a time; a call made meanwhile runs once the current one ends.
  const inFlight = useRef<Promise<void> | null>(null);
  const again = useRef(false);

  /** Fetches the latest conversation straight from the database. */
  const load = useCallback((): Promise<void> => {
    if (inFlight.current) {
      again.current = true;
      return inFlight.current;
    }
    const run = (async () => {
      do {
        again.current = false;
        try {
          const latest = await getAdminTicketAction(ticketId);
          if (!isActionError(latest)) setTicket((current) => (versionOf(current) === versionOf(latest) ? current : latest));
        } catch {
          // Offline or a blip: the next check tries again.
        }
      } while (again.current);
      inFlight.current = null;
    })();
    inFlight.current = run;
    return run;
  }, [ticketId]);

  // Live updates: poll while the tab is visible, check at once when it becomes
  // visible again, and right away when a push notification for this ticket arrives.
  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && load();
    const interval = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);

    const onPush = (e: MessageEvent) => {
      if (e.data?.type === "admin-notification" && e.data.url === `/admin/support/${ticketId}`) load();
    };
    navigator.serviceWorker?.addEventListener("message", onPush);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
      navigator.serviceWorker?.removeEventListener("message", onPush);
    };
  }, [load, ticketId]);

  // Messages that arrive while the admin is looking at the ticket count as read.
  useEffect(() => {
    if (ticket.unread && document.visibilityState === "visible") markTicketReadAction(ticket.id).catch(() => {});
  }, [ticket.id, ticket.unread, ticket.messages.length]);

  const count = ticket.messages.length;
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [count]);

  function reply(close: boolean) {
    setError(null);
    setSent(null);
    startTransition(async () => {
      try {
        const result = await replyAsAdminAction({ ticketId: ticket.id, message: draft, close });
        if (isActionError(result)) {
          setError(result.error);
          return;
        }
        setDraft("");
        await load();
        setSent(close ? "Reply sent and ticket closed. The customer has been emailed." : "Reply sent. The customer has been emailed.");
      } catch {
        setError("The reply couldn't be sent. Please check your connection and try again.");
      }
    });
  }

  function setStatus(status: "closed" | "open") {
    setError(null);
    setSent(null);
    startTransition(async () => {
      try {
        const result = await setTicketStatusAction(ticket.id, status);
        if (isActionError(result)) setError(result.error);
        else await load();
      } catch {
        setError("The ticket couldn't be updated. Please try again.");
      }
    });
  }

  const canSend = draft.trim().length >= 2 && !pending;

  return (
    <div className="mx-auto mt-6 grid w-full max-w-6xl items-start gap-5 px-1 pb-16 sm:px-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      {/* ───── Conversation ───── */}
      <section className="flex min-w-0 flex-col rounded-2xl border border-stone-200 bg-background shadow-sm">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 p-5">
          <div className="min-w-0">
            <h1 className="font-title text-2xl break-words">{ticket.subject}</h1>
            <p className="mt-1 text-sm text-stone-500">
              {ticket.ticketNumber} · {topicLabel(ticket.topic)}
            </p>
          </div>
          <StatusPill status={ticket.status} label={ADMIN_TICKET_STATUS_LABELS[ticket.status]} />
        </header>

        <ol className="flex flex-col gap-4 p-5" aria-label="Conversation">
          {ticket.messages.map((m) => {
            const staff = m.author === "admin";
            return (
              <li key={m.id} className={cn("flex flex-col", staff ? "items-end" : "items-start")}>
                <div
                  className={cn(
                    "max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed break-words whitespace-pre-wrap",
                    staff ? "rounded-br-md bg-primary text-font-light" : "rounded-bl-md bg-stone-100 text-font",
                  )}
                >
                  {m.body}
                </div>
                <p className="mt-1 px-1 text-[11px] text-stone-400" title={dateTime.format(new Date(m.createdAt))}>
                  {staff ? `${m.authorName} (team)` : m.authorName} · {timeAgo(m.createdAt)}
                </p>
              </li>
            );
          })}
        </ol>
        <div ref={endRef} />

        <div className="border-t border-stone-100 p-5">
          {sent && (
            <p role="status" className="mb-3 flex items-center gap-2 text-sm text-emerald-700">
              <CheckCircle2 className="size-4" /> {sent}
            </p>
          )}
          {error && (
            <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          {ticket.status === "closed" && (
            <p className="mb-2 text-xs text-stone-500">This ticket is closed. Replying will mark it as answered.</p>
          )}
          <label htmlFor="reply" className="sr-only">
            Reply to {ticket.customerName}
          </label>
          <textarea
            id="reply"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={4}
            maxLength={SUPPORT_LIMITS.messageLength}
            placeholder={`Reply to ${ticket.customerName}…`}
            className="w-full resize-y rounded-xl border border-stone-200 px-3.5 py-3 text-sm shadow-sm outline-secondary placeholder:text-stone-400"
          />
          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            <p className="mr-auto text-xs text-stone-400">The customer gets your reply by email.</p>
            <button
              type="button"
              disabled={!canSend}
              onClick={() => reply(true)}
              className="rounded-full border border-stone-300 bg-background px-4 py-2 text-[13px] font-medium text-primary shadow-sm transition hover:bg-stone-100 disabled:opacity-50"
            >
              Send & close
            </button>
            <button
              type="button"
              disabled={!canSend}
              onClick={() => reply(false)}
              className="flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-[13px] font-medium text-font-light shadow-lg transition hover:bg-primary/85 disabled:opacity-50"
            >
              {pending && <Loader2 className="size-4 animate-spin" />}
              Send reply
            </button>
          </div>
        </div>
      </section>

      {/* ───── Details ───── */}
      <aside className="flex flex-col gap-4 lg:sticky lg:top-4">
        <section className="rounded-2xl border border-stone-200 bg-background p-5 text-sm shadow-sm">
          <h2 className="font-title text-lg">Customer</h2>
          <p className="mt-3 font-medium">{ticket.customerName}</p>
          <p className="break-all text-stone-600">{ticket.customerEmail}</p>
          {ticket.orderNumber && (
            <>
              <p className="mt-4 text-xs font-medium tracking-wide text-stone-500 uppercase">Order</p>
              <Link href="/admin/orders" className="mt-1 inline-block font-medium text-secondary hover:underline">
                {ticket.orderNumber}
              </Link>
            </>
          )}
          <p className="mt-4 text-xs font-medium tracking-wide text-stone-500 uppercase">Opened</p>
          <p className="mt-1 text-stone-600">{dateTime.format(new Date(ticket.createdAt))}</p>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-background p-5 text-sm shadow-sm">
          <h2 className="font-title text-lg">Status</h2>
          <p className="mt-2 text-stone-600">
            {ticket.status === "open"
              ? "The customer is waiting for a reply."
              : ticket.status === "answered"
                ? "You've replied; waiting on the customer."
                : "Resolved. The customer can reopen it by replying."}
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => setStatus(ticket.status === "closed" ? "open" : "closed")}
            className="mt-4 w-full rounded-full border border-stone-300 px-4 py-2 text-[13px] font-medium transition hover:bg-stone-100 disabled:opacity-50"
          >
            {ticket.status === "closed" ? "Reopen ticket" : "Close without replying"}
          </button>
        </section>

        <Link href="/admin/support" className="text-center text-sm text-stone-500 hover:text-font hover:underline">
          All tickets
        </Link>
      </aside>
    </div>
  );
}
