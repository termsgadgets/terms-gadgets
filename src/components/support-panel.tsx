"use client";

import { ChevronLeft, LifeBuoy, Loader2, Send } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { getMyOrdersAction } from "@/app/actions/account";
import {
  closeMyTicketAction,
  createTicketAction,
  getMyTicketAction,
  getMyTicketsAction,
  replyToMyTicketAction,
} from "@/app/actions/support";
import { isActionError } from "@/lib/actions";
import { SUPPORT_LIMITS, SUPPORT_STATUS_LABELS, SUPPORT_TOPICS } from "@/lib/constants";
import type { Order, SupportTicket, SupportTicketStatus, SupportTicketSummary } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";
import { Button, Field } from "./ui/form";

/** How often an open conversation checks for new replies (while the tab is visible). */
const POLL_MS = 20_000;

type View = { kind: "list" } | { kind: "new" } | { kind: "ticket"; id: string; initial?: SupportTicket };

/**
 * Account → Support: the customer's support requests ("tickets"). They can open
 * one, follow the conversation, reply and close it. `initialTicketId` opens a
 * conversation straight away (the link in the "we've replied" email).
 */
export function SupportPanel({ initialTicketId }: { initialTicketId?: string }) {
  const [view, setView] = useState<View>(initialTicketId ? { kind: "ticket", id: initialTicketId } : { kind: "list" });

  if (view.kind === "new") {
    return (
      <NewTicketForm
        onCancel={() => setView({ kind: "list" })}
        onCreated={(ticket) => setView({ kind: "ticket", id: ticket.id, initial: ticket })}
      />
    );
  }
  if (view.kind === "ticket") {
    return <TicketThread key={view.id} id={view.id} initial={view.initial} onBack={() => setView({ kind: "list" })} />;
  }
  return <TicketList onOpen={(id) => setView({ kind: "ticket", id })} onNew={() => setView({ kind: "new" })} />;
}

/* ─────────────────────────────── Helpers ─────────────────────────────── */

const STATUS_STYLES: Record<SupportTicketStatus, string> = {
  open: "bg-amber-50 text-amber-700",
  answered: "bg-sky-50 text-sky-700",
  closed: "bg-stone-100 text-stone-600",
};

function StatusBadge({ status }: { status: SupportTicketStatus }) {
  return (
    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", STATUS_STYLES[status])}>
      {SUPPORT_STATUS_LABELS[status]}
    </span>
  );
}

function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
      {children}
    </p>
  );
}

const topicLabel = (id: string) => SUPPORT_TOPICS.find((t) => t.id === id)?.label ?? "Other";

/* ──────────────────────────────── List ──────────────────────────────── */

function TicketList({ onOpen, onNew }: { onOpen: (id: string) => void; onNew: () => void }) {
  const [tickets, setTickets] = useState<SupportTicketSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getMyTicketsAction().then(
      (result) => {
        if (cancelled) return;
        if (isActionError(result)) setError(result.error);
        else setTickets(result);
      },
      () => !cancelled && setError("Couldn't load your requests. Check your connection and try again."),
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (error) {
    return (
      <div className="space-y-3">
        <ErrorNote>{error}</ErrorNote>
        <Button
          variant="outline"
          className="w-full"
          onClick={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  if (!tickets) {
    return (
      <div className="space-y-3" role="status" aria-label="Loading">
        {[0, 1].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-xl bg-font-light/50" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-font-light-muted">Questions about an order, payment or product? We&apos;re here to help.</p>
      <Button className="w-full" onClick={onNew}>
        New support request
      </Button>

      {tickets.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-font-light px-6 py-10 text-center">
          <LifeBuoy className="size-8 text-font-muted" />
          <p className="mt-3 font-medium">No support requests yet</p>
          <p className="mt-1 text-sm text-font-light-muted">Start one and our team will reply here and by email.</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {tickets.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onOpen(t.id)}
                className={cn(
                  "w-full rounded-xl border px-4 py-3 text-left transition hover:border-primary",
                  t.unread ? "border-primary bg-font-light/20" : "border-font-light",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className={cn("min-w-0 truncate text-sm", t.unread ? "font-semibold" : "font-medium")}>{t.subject}</p>
                  <StatusBadge status={t.status} />
                </div>
                <p className="mt-1 line-clamp-1 text-xs text-font-light-muted">
                  {t.lastMessageAuthor === "admin" ? "Support: " : "You: "}
                  {t.lastMessagePreview}
                </p>
                <p className="mt-1.5 flex items-center gap-2 text-[11px] text-font-muted">
                  {t.unread && <span className="size-1.5 rounded-full bg-secondary" aria-label="New reply" />}
                  {t.ticketNumber} · {timeAgo(t.lastMessageAt)}
                </p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ──────────────────────────────── New ──────────────────────────────── */

function NewTicketForm({ onCancel, onCreated }: { onCancel: () => void; onCreated: (ticket: SupportTicket) => void }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState<{ text: string; path?: string } | null>(null);
  const [pending, startTransition] = useTransition();

  // Offer the customer's recent orders to link (optional).
  useEffect(() => {
    let cancelled = false;
    getMyOrdersAction().then(
      (result) => !cancelled && !isActionError(result) && setOrders(result.slice(0, 20)),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, []);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const text = (key: string) => String(data.get(key) ?? "");
    setError(null);
    startTransition(async () => {
      try {
        const result = await createTicketAction({
          topic: text("topic") as SupportTicket["topic"],
          subject: text("subject"),
          orderNumber: text("orderNumber") || undefined,
          message: text("message"),
        });
        if (isActionError(result)) setError({ text: result.error, path: result.path });
        else onCreated(result);
      } catch {
        setError({ text: "Your request couldn't be sent. Please check your connection and try again." });
      }
    });
  }

  const selectClass =
    "w-full rounded-lg border border-font-light bg-background px-3.5 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10";

  return (
    <form onSubmit={submit} className="space-y-4">
      <button type="button" onClick={onCancel} className="-ml-1 flex items-center gap-1 text-sm text-font-light-muted hover:text-font">
        <ChevronLeft className="size-4" /> All requests
      </button>
      <p className="font-medium">New support request</p>
      {error && <ErrorNote>{error.text}</ErrorNote>}

      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">What&apos;s it about?</span>
        <select name="topic" required defaultValue="" className={selectClass}>
          <option value="" disabled>
            Choose a topic
          </option>
          {SUPPORT_TOPICS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </label>

      {orders.length > 0 && (
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">
            Related order <span className="font-normal text-font-light-muted">(optional)</span>
          </span>
          <select name="orderNumber" defaultValue="" className={selectClass}>
            <option value="">None</option>
            {orders.map((o) => (
              <option key={o.id} value={o.orderNumber}>
                {o.orderNumber} · {new Date(o.createdAt).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}
              </option>
            ))}
          </select>
        </label>
      )}

      <Field label="Subject" name="subject" required maxLength={SUPPORT_LIMITS.subjectLength} placeholder="e.g. Transfer sent but order still pending" />

      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Message</span>
        <textarea
          name="message"
          required
          rows={5}
          maxLength={SUPPORT_LIMITS.messageLength}
          placeholder="Tell us what happened and how we can help."
          className="w-full resize-y rounded-lg border border-font-light bg-background px-3.5 py-2.5 text-sm outline-none transition placeholder:text-font-muted focus:border-primary focus:ring-2 focus:ring-primary/10"
        />
      </label>

      <div className="flex gap-3">
        <Button type="button" variant="ghost" className="flex-1" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" className="flex-1" loading={pending}>
          Send request
        </Button>
      </div>
    </form>
  );
}

/* ─────────────────────────────── Thread ─────────────────────────────── */

function TicketThread({ id, initial, onBack }: { id: string; initial?: SupportTicket; onBack: () => void }) {
  const [ticket, setTicket] = useState<SupportTicket | null>(initial ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, startSending] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  const refresh = useEffectEvent((onError?: (message: string) => void) => {
    getMyTicketAction(id).then(
      (result) => {
        if (isActionError(result)) onError?.(result.error);
        else setTicket(result);
      },
      () => onError?.("Couldn't load this conversation. Check your connection and try again."),
    );
  });

  // Load (also marks our replies as read), then check for new replies while it's open.
  useEffect(() => {
    refresh(setLoadError);
    const tick = () => document.visibilityState === "visible" && refresh();
    const interval = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [id]);

  // Keep the newest message in view.
  const count = ticket?.messages.length ?? 0;
  useEffect(() => {
    if (count) endRef.current?.scrollIntoView({ block: "nearest" });
  }, [count]);

  if (loadError && !ticket) {
    return (
      <div className="space-y-3">
        <BackToList onBack={onBack} />
        <ErrorNote>{loadError}</ErrorNote>
      </div>
    );
  }
  if (!ticket) {
    return (
      <div className="grid place-content-center py-16" role="status" aria-label="Loading">
        <Loader2 className="size-6 animate-spin text-font-muted" />
      </div>
    );
  }

  const current = ticket;

  function send(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startSending(async () => {
      try {
        const result = await replyToMyTicketAction({ ticketId: current.id, message: draft });
        if (isActionError(result)) setError(result.error);
        else {
          setTicket(result);
          setDraft("");
        }
      } catch {
        setError("Your message couldn't be sent. Please try again.");
      }
    });
  }

  function closeTicket() {
    setError(null);
    startSending(async () => {
      try {
        const result = await closeMyTicketAction(current.id);
        if (isActionError(result)) setError(result.error);
        else setTicket(result);
      } catch {
        setError("The request couldn't be closed. Please try again.");
      }
    });
  }

  return (
    <div className="space-y-4">
      <BackToList onBack={onBack} />

      <div>
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 font-medium">{current.subject}</p>
          <StatusBadge status={current.status} />
        </div>
        <p className="mt-0.5 text-xs text-font-light-muted">
          {current.ticketNumber} · {topicLabel(current.topic)}
          {current.orderNumber && ` · Order ${current.orderNumber}`}
        </p>
      </div>

      <ol className="space-y-3" aria-label="Conversation">
        {current.messages.map((m) => {
          const mine = m.author === "customer";
          return (
            <li key={m.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap",
                  mine ? "rounded-br-md bg-primary text-white" : "rounded-bl-md bg-font-light/50 text-font",
                )}
              >
                {m.body}
              </div>
              <p className="mt-1 px-1 text-[11px] text-font-muted">
                {mine ? "You" : `${m.authorName} · Terms Gadgets`} · {timeAgo(m.createdAt)}
              </p>
            </li>
          );
        })}
      </ol>
      <div ref={endRef} />

      {error && <ErrorNote>{error}</ErrorNote>}

      <form onSubmit={send} className="space-y-2">
        {current.status === "closed" && (
          <p className="text-xs text-font-light-muted">This request is closed. Sending a message will reopen it.</p>
        )}
        <div className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={2}
            maxLength={SUPPORT_LIMITS.messageLength}
            placeholder="Write a message…"
            aria-label="Your message"
            className="min-w-0 flex-1 resize-y rounded-xl border border-font-light bg-background px-3.5 py-2.5 text-sm outline-none transition placeholder:text-font-muted focus:border-primary focus:ring-2 focus:ring-primary/10"
          />
          <Button type="submit" aria-label="Send message" loading={sending} disabled={draft.trim().length < 2} className="size-11 shrink-0 p-0">
            {!sending && <Send className="size-4" />}
          </Button>
        </div>
        {current.status !== "closed" && (
          <button
            type="button"
            onClick={closeTicket}
            disabled={sending}
            className="text-xs text-font-light-muted underline-offset-4 hover:text-font hover:underline"
          >
            My issue is resolved, close this request
          </button>
        )}
      </form>
    </div>
  );
}

function BackToList({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" onClick={onBack} className="-ml-1 flex items-center gap-1 text-sm text-font-light-muted hover:text-font">
      <ChevronLeft className="size-4" /> All requests
    </button>
  );
}
