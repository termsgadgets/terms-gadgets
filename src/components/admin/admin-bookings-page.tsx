"use client";

import {
  acceptBookingAction,
  cancelBookingAction,
  completeBookingAction,
  declineBookingAction,
  markBookingPaidAction,
  rescheduleBookingAction,
} from "@/app/actions/bookings";
import { isActionError, type ActionError } from "@/lib/actions";
import type { AdminBookingsPage as AdminBookingsData } from "@/lib/booking";
import { addDays, availableTimeSlots, formatBookingSlot, formatBookingTime, lagosToday } from "@/lib/booking-dates";
import { BOOKING_STATUS_LABELS, BOOKING_STATUSES, BOOKING_TIME_SLOTS, SERVICE_MODE_LABELS } from "@/lib/constants";
import type { Booking, BookingStatus } from "@/lib/types";
import { buildQuery } from "@/lib/url-params";
import { CURRENCY_SYMBOL, cn, formatPrice, formatServicePrice } from "@/lib/utils";
import { createColumnHelper, rowExpandingFeature, rowPaginationFeature, tableFeatures, useTable } from "@tanstack/react-table";
import { ChevronDown, Loader2, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Calendar } from "../ui/calendar";
import { DataTable, EmptyState, StatusPill, StatusTabs, TablePagination, useUrlPagination } from "./data-table";

const features = tableFeatures({ rowPaginationFeature, rowExpandingFeature });
const column = createColumnHelper<typeof features, Booking>();

const createdFormat = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** How far ahead admins can propose a new date. */
const RESCHEDULE_WINDOW_DAYS = 365;

const columns = column.columns([
  column.display({
    id: "expand",
    header: () => <span className="sr-only">Details</span>,
    cell: ({ row }) => (
      <button
        type="button"
        onClick={() => row.toggleExpanded()}
        aria-expanded={row.getIsExpanded()}
        aria-label={`${row.getIsExpanded() ? "Hide" : "Show"} details for booking ${row.original.bookingNumber}`}
        className="grid size-7 place-content-center rounded-full text-stone-500 transition hover:bg-stone-100 hover:text-font"
      >
        <ChevronDown size={16} className={cn("transition-transform", row.getIsExpanded() && "rotate-180")} />
      </button>
    ),
  }),
  column.accessor("bookingNumber", {
    header: "Booking",
    cell: ({ row }) => (
      <div className="whitespace-nowrap">
        <p className="font-medium text-font">{row.original.bookingNumber}</p>
        <p className="text-xs text-stone-500">Booked {createdFormat.format(new Date(row.original.createdAt))}</p>
      </div>
    ),
  }),
  column.accessor("name", {
    header: "Customer",
    cell: ({ row }) => (
      <div className="min-w-36">
        <p className="truncate text-font">{row.original.name}</p>
        <p className="truncate text-xs text-stone-500">{row.original.phone}</p>
      </div>
    ),
  }),
  column.accessor((b) => b.service.title, {
    id: "service",
    header: "Service",
    cell: ({ row }) => (
      <div className="min-w-40">
        <p className="truncate text-font">{row.original.service.title}</p>
        <p className="text-xs text-stone-500">{SERVICE_MODE_LABELS[row.original.mode]}</p>
      </div>
    ),
  }),
  column.accessor("date", {
    header: "When",
    cell: ({ row }) => {
      const b = row.original;
      return (
        <div className="whitespace-nowrap">
          <p className={cn("text-font", b.proposed && "text-stone-400 line-through")}>{formatBookingSlot(b.date, b.time)}</p>
          {b.proposed && <p className="text-xs text-violet-700">Proposed: {formatBookingSlot(b.proposed.date, b.proposed.time)}</p>}
        </div>
      );
    },
  }),
  column.accessor("total", {
    header: "Total",
    cell: ({ row }) => (
      <span className="font-medium whitespace-nowrap tabular-nums">
        {row.original.total != null ? formatPrice(row.original.total) : <span className="text-stone-400">{formatServicePrice(row.original.service)}</span>}
      </span>
    ),
  }),
  column.accessor("status", {
    header: "Status",
    cell: ({ getValue }) => <StatusPill status={getValue()} label={BOOKING_STATUS_LABELS[getValue()]} />,
  }),
]);

/* ─────────────────────────── Expanded details ─────────────────────────── */

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium tracking-wide text-stone-500 uppercase">{label}</p>
      <div className="text-sm leading-relaxed text-stone-700">{children}</div>
    </div>
  );
}

function BookingDetails({ booking, hasBank }: { booking: Booking; hasBank: boolean }) {
  const b = booking;
  return (
    <div className="grid gap-5 rounded-xl border border-stone-200 bg-background p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="space-y-4">
        <Detail label={SERVICE_MODE_LABELS[b.mode]}>
          {b.mode === "home" && b.address ? (
            <address className="not-italic">
              {b.address.address}
              <br />
              {b.address.city}, {b.address.region}
            </address>
          ) : (
            <p>{b.officeLocation?.address ?? "The customer comes to your office."}</p>
          )}
        </Detail>
        <Detail label="Contact">
          <p>{b.name}</p>
          <p>{b.phone}</p>
          <p>{b.email}</p>
        </Detail>
        {b.notes && (
          <Detail label="Customer's note">
            <p className="whitespace-pre-wrap">{b.notes}</p>
          </Detail>
        )}
        <Detail label="Price">
          {b.total != null ? (
            <dl className="space-y-0.5">
              <Line label="Service" value={formatPrice(b.serviceFee ?? 0)} />
              {b.mode === "home" && <Line label="Home visit fee" value={b.homeFee ? formatPrice(b.homeFee) : "Free"} />}
              <Line label="Total" value={formatPrice(b.total)} strong />
            </dl>
          ) : (
            <p>
              {formatServicePrice(b.service)} <span className="text-stone-500">(listed price; set the final price when you accept)</span>
            </p>
          )}
        </Detail>
        {b.adminNote && (
          <Detail label="Your note to the customer">
            <p className="whitespace-pre-wrap">{b.adminNote}</p>
          </Detail>
        )}
      </div>

      <BookingActions booking={b} hasBank={hasBank} />
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong && "font-semibold text-font")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

/* ─────────────────────────────── Actions ─────────────────────────────── */

type Panel = "accept" | "reschedule" | "decline" | "cancel" | "paid" | null;

const AFTER_STATUS: Partial<Record<BookingStatus, string>> = {
  rescheduled: "Waiting for the customer to accept or decline the new date. You'll be notified when they answer.",
  confirmed: "Waiting for the customer's bank transfer. Mark it paid once the money arrives.",
  paid: "Paid. Mark it completed once the service is done.",
  completed: "This booking is complete.",
  declined: "You declined this booking.",
};

function BookingActions({ booking, hasBank }: { booking: Booking; hasBank: boolean }) {
  const [panel, setPanel] = useState<Panel>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const s = booking.status;

  function run(action: () => Promise<{ success: true } | ActionError>) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (isActionError(result)) setError(result.error);
        else setPanel(null);
      } catch {
        setError("Couldn't update the booking. Please try again.");
      }
    });
  }

  const cancelledWhy =
    booking.cancelReason === "expired"
      ? "Cancelled automatically: payment wasn't confirmed by the end of the day after the booking date."
      : booking.cancelReason === "declined_reschedule"
        ? "Cancelled: the customer declined the new date."
        : "You cancelled this booking.";

  const buttons: { id: Panel; label: string; primary?: boolean; danger?: boolean }[] =
    s === "requested"
      ? [
          { id: "accept", label: "Accept", primary: true },
          { id: "reschedule", label: "Propose another date" },
          { id: "decline", label: "Decline", danger: true },
        ]
      : s === "rescheduled"
        ? [
            { id: "reschedule", label: "Change proposed date" },
            { id: "cancel", label: "Cancel booking", danger: true },
          ]
        : s === "confirmed"
          ? [
              { id: "paid", label: "Mark as paid", primary: true },
              { id: "reschedule", label: "Propose another date" },
              { id: "cancel", label: "Cancel booking", danger: true },
            ]
          : s === "paid"
            ? [
                { id: null, label: "Mark as completed", primary: true },
                { id: "reschedule", label: "Propose another date" },
                { id: "cancel", label: "Cancel booking", danger: true },
              ]
            : [];

  return (
    <div className="space-y-3 rounded-xl bg-stone-50 p-4">
      <p className="text-sm text-stone-600">{s === "cancelled" ? cancelledWhy : (AFTER_STATUS[s] ?? "A customer wants to book this service. Accept it, propose another date, or decline it.")}</p>

      {buttons.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {buttons.map((btn) => (
            <button
              key={btn.label}
              type="button"
              disabled={pending}
              onClick={() => {
                setError(null);
                if (btn.id === null) run(() => completeBookingAction(booking.id));
                else setPanel(panel === btn.id ? null : btn.id);
              }}
              aria-pressed={btn.id !== null && panel === btn.id}
              className={cn(
                "rounded-full px-4 py-1.5 text-[13px] font-medium transition disabled:opacity-50",
                btn.primary
                  ? "bg-primary text-font-light hover:bg-primary/85"
                  : btn.danger
                    ? "border border-red-200 bg-background text-red-600 hover:bg-red-50"
                    : "border border-stone-200 bg-background text-font hover:border-stone-400",
                btn.id !== null && panel === btn.id && "ring-2 ring-stone-300",
              )}
            >
              {btn.label}
            </button>
          ))}
          {pending && <Loader2 size={16} className="animate-spin self-center text-stone-400" aria-label="Saving" />}
        </div>
      )}

      {!hasBank && (panel === "accept" || panel === "reschedule") && booking.paymentStatus === "unpaid" && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Add your bank details in{" "}
          <Link href="/admin/settings" className="underline">
            Settings
          </Link>{" "}
          first, so the customer knows where to pay.
        </p>
      )}

      {panel === "accept" && (
        <AcceptForm
          booking={booking}
          pending={pending}
          onSubmit={(fees, note) => run(() => acceptBookingAction({ bookingId: booking.id, ...fees, note }))}
        />
      )}
      {panel === "reschedule" && (
        <RescheduleForm
          booking={booking}
          pending={pending}
          onSubmit={(values) => run(() => rescheduleBookingAction({ bookingId: booking.id, ...values }))}
        />
      )}
      {(panel === "decline" || panel === "cancel") && (
        <NoteForm
          key={panel}
          pending={pending}
          label={panel === "decline" ? "Decline booking" : "Cancel booking"}
          hint={
            panel === "decline"
              ? "Optional: tell the customer why (it's included in the email)."
              : booking.paymentStatus === "paid"
                ? "The customer has paid: the email tells them they'll be refunded. Refund them yourself. Optional: say why."
                : "Optional: tell the customer why (it's included in the email)."
          }
          onSubmit={(note) =>
            run(() =>
              panel === "decline"
                ? declineBookingAction({ bookingId: booking.id, note })
                : cancelBookingAction({ bookingId: booking.id, note }),
            )
          }
        />
      )}
      {panel === "paid" && (
        <div className="space-y-2 rounded-lg border border-stone-200 bg-background p-3 text-sm">
          <p>
            Confirm you&apos;ve received <strong>{formatPrice(booking.total ?? 0)}</strong> with the reference{" "}
            <strong>{booking.bookingNumber}</strong>. The customer will be emailed.
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => markBookingPaidAction(booking.id))}
            className="rounded-full bg-primary px-4 py-1.5 text-[13px] font-medium text-font-light disabled:opacity-50"
          >
            Yes, mark as paid
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

const inputClass =
  "h-10 w-full rounded-lg border border-stone-200 bg-background px-3 text-sm shadow-sm outline-secondary placeholder:text-stone-400";

function MoneyInput({ label, name, defaultValue, hint }: { label: string; name: string; defaultValue?: number; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-400">{CURRENCY_SYMBOL}</span>
        <input name={name} inputMode="decimal" autoComplete="off" defaultValue={defaultValue} className={cn(inputClass, "pl-7")} />
      </span>
      {hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

function NoteInput({ label = "Note to the customer (optional)", placeholder }: { label?: string; placeholder?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      <textarea name="note" rows={2} maxLength={1_000} placeholder={placeholder} className={cn(inputClass, "h-auto py-2")} />
    </label>
  );
}

type Fees = { serviceFee: string; homeFee: string };
const readFees = (data: FormData): Fees => ({
  serviceFee: String(data.get("serviceFee") ?? ""),
  homeFee: String(data.get("homeFee") ?? ""),
});
const readNote = (data: FormData) => String(data.get("note") ?? "") || undefined;

function FeeFields({ booking }: { booking: Booking }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <MoneyInput
        label="Service price"
        name="serviceFee"
        defaultValue={booking.serviceFee ?? booking.service.price}
        hint={booking.service.priceFrom ? `Listed as ${formatServicePrice(booking.service)}` : undefined}
      />
      {booking.mode === "home" && (
        <MoneyInput
          label="Home visit fee"
          name="homeFee"
          defaultValue={booking.homeFee}
          hint={`For ${booking.address?.city ?? "their location"}. Leave empty for none.`}
        />
      )}
    </div>
  );
}

function AcceptForm({
  booking,
  pending,
  onSubmit,
}: {
  booking: Booking;
  pending: boolean;
  onSubmit: (fees: Fees, note?: string) => void;
}) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    onSubmit(readFees(data), readNote(data));
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-stone-200 bg-background p-3">
      <p className="text-sm">
        Accept for <strong>{formatBookingSlot(booking.date, booking.time)}</strong>. The customer is emailed the total and your bank
        details, and pays before the booking date.
      </p>
      <FeeFields booking={booking} />
      <NoteInput placeholder="e.g. Please have your receipt ready." />
      <button type="submit" disabled={pending} className="rounded-full bg-primary px-4 py-1.5 text-[13px] font-medium text-font-light disabled:opacity-50">
        Accept booking
      </button>
    </form>
  );
}

function RescheduleForm({
  booking,
  pending,
  onSubmit,
}: {
  booking: Booking;
  pending: boolean;
  onSubmit: (values: { date: string; time: string; note?: string } & Partial<Fees>) => void;
}) {
  const today = lagosToday();
  const [date, setDate] = useState<string | null>(booking.proposed?.date ?? null);
  const [time, setTime] = useState(booking.proposed?.time ?? "");
  const [localError, setLocalError] = useState<string | null>(null);
  const slots = date ? availableTimeSlots(date) : BOOKING_TIME_SLOTS;
  const paid = booking.paymentStatus === "paid";

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!date) return setLocalError("Pick a day on the calendar.");
    if (!time || !slots.includes(time)) return setLocalError("Pick a time.");
    setLocalError(null);
    const data = new FormData(e.currentTarget);
    onSubmit({ date, time, note: readNote(data), ...(paid ? {} : readFees(data)) });
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-stone-200 bg-background p-3">
      <p className="text-sm">
        Can&apos;t make {formatBookingSlot(booking.date, booking.time)}? Propose another day and time. The customer can accept it or
        decline it (which cancels the booking).
      </p>
      <div className="flex flex-col gap-4 sm:flex-row">
        <Calendar
          selected={date ? [date] : []}
          onSelect={(d) => {
            setDate(d);
            if (time && !availableTimeSlots(d).includes(time)) setTime("");
          }}
          min={today}
          max={addDays(today, RESCHEDULE_WINDOW_DAYS)}
          today={today}
          disabledReason={(d) => (availableTimeSlots(d).length ? null : "No times left")}
          className="sm:w-64"
        />
        <div className="flex-1">
          <p className="mb-1.5 text-sm font-medium">Time</p>
          <div className="flex flex-wrap gap-1.5">
            {BOOKING_TIME_SLOTS.map((slot) => {
              const available = !date || slots.includes(slot);
              return (
                <button
                  key={slot}
                  type="button"
                  disabled={!available}
                  aria-pressed={time === slot}
                  onClick={() => setTime(slot)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs tabular-nums transition",
                    time === slot ? "border-primary bg-primary text-font-light" : "border-stone-200 hover:border-stone-400",
                    !available && "cursor-not-allowed opacity-40 line-through",
                  )}
                >
                  {formatBookingTime(slot)}
                </button>
              );
            })}
          </div>
          {date && time && <p className="mt-3 text-sm">New date: <strong>{formatBookingSlot(date, time)}</strong></p>}
        </div>
      </div>
      {paid ? (
        <p className="text-xs text-stone-500">The customer has already paid {formatPrice(booking.total ?? 0)}, so the price stays the same.</p>
      ) : (
        <FeeFields booking={booking} />
      )}
      <NoteInput placeholder="e.g. Our technician is away that day. Sorry about that!" />
      {localError && <p className="text-xs text-red-600">{localError}</p>}
      <button type="submit" disabled={pending} className="rounded-full bg-primary px-4 py-1.5 text-[13px] font-medium text-font-light disabled:opacity-50">
        Send new date to customer
      </button>
    </form>
  );
}

function NoteForm({
  label,
  hint,
  pending,
  onSubmit,
}: {
  label: string;
  hint: string;
  pending: boolean;
  onSubmit: (note?: string) => void;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(readNote(new FormData(e.currentTarget)));
      }}
      className="space-y-3 rounded-lg border border-stone-200 bg-background p-3"
    >
      <NoteInput label="Reason (optional)" />
      <p className="text-xs text-stone-500">{hint}</p>
      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-red-600 px-4 py-1.5 text-[13px] font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
      >
        {label}
      </button>
    </form>
  );
}

/* ─────────────────────────────── Page ─────────────────────────────── */

const STATUS_TABS: { value: BookingStatus | undefined; label: string }[] = [
  { value: undefined, label: "All" },
  ...BOOKING_STATUSES.map((value) => ({ value, label: BOOKING_STATUS_LABELS[value] })),
];

const EMPTY: Booking[] = [];

type Props = {
  data: AdminBookingsData | null;
  page: number;
  pageSize: number;
  status?: BookingStatus;
  /** Booking ID search (full or partial). */
  query?: string;
  /** Bank details are needed before bookings can be accepted. */
  hasBank: boolean;
};

export default function AdminBookingsPage({ data, page, pageSize, status, query, hasBank }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [searching, startSearch] = useTransition();
  const params = { status, q: query, page: page > 1 ? String(page) : undefined };
  const { pagination, onPaginationChange, navigating } = useUrlPagination({ page, pageSize, params });

  const table = useTable({
    features,
    columns,
    data: data?.rows ?? EMPTY,
    manualPagination: true,
    rowCount: data?.total ?? 0,
    state: { pagination },
    onPaginationChange,
    getRowCanExpand: () => true,
    getRowId: (row) => row.id,
    // A search for one booking opens it straight away (links from notifications and emails).
    initialState: { expanded: query && data?.rows.length === 1 ? { [data.rows[0].id]: true } : {} },
  });

  if (!data) {
    return <p className="mt-10 text-center text-sm text-stone-500">Bookings couldn&apos;t be loaded. Refresh to try again.</p>;
  }

  const noBookingsYet = Object.values(data.counts).every((n) => !n);

  return (
    <div className="mt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <StatusTabs tabs={STATUS_TABS} active={status} counts={data.counts} params={params} />
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
            startSearch(() => router.push(`${pathname}${buildQuery(params, { q: q || undefined, page: undefined })}`));
          }}
          className="relative w-full sm:w-72"
        >
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-400" />
          <input
            key={query ?? ""}
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Search by booking ID, e.g. SV-261206-4F2A9C"
            aria-label="Search bookings by booking ID"
            autoComplete="off"
            spellCheck={false}
            className={cn(
              "h-9 w-full rounded-full border border-stone-200 bg-background pr-3 pl-9 text-sm shadow-sm outline-secondary placeholder:text-stone-400",
              searching && "opacity-60",
            )}
          />
        </form>
      </div>

      <DataTable
        table={table}
        className={cn(navigating && "opacity-60 transition-opacity")}
        isExpanded={(row) => row.getIsExpanded()}
        renderExpanded={(row) => <BookingDetails booking={row.original} hasBank={hasBank} />}
        empty={
          noBookingsYet ? (
            <EmptyState
              title="No bookings yet"
              message="When customers book one of your services, the request shows up here for you to accept."
              action={
                <Link href="/admin/services" className="rounded-full bg-primary px-5 py-2.5 text-[13px] font-medium text-font-light">
                  Manage services
                </Link>
              }
            />
          ) : query ? (
            <EmptyState
              title={`No bookings matching "${query}"`}
              message={status ? "Check the booking ID, or search across all statuses." : "Check the booking ID and try again. Part of it, like the last 6 characters, works too."}
            />
          ) : (
            <EmptyState title="No bookings with this status" message="Pick another status to see more bookings." />
          )
        }
      />

      <TablePagination
        pageIndex={table.state.pagination.pageIndex}
        pageSize={pageSize}
        pageCount={table.getPageCount()}
        total={data.total}
        canPrevious={table.getCanPreviousPage()}
        canNext={table.getCanNextPage()}
        onPrevious={() => table.previousPage()}
        onNext={() => table.nextPage()}
        navigating={navigating}
      />
    </div>
  );
}
