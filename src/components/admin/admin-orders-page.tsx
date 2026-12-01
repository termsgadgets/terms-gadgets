"use client";

import { updateOrderStatusAction } from "@/app/actions/orders";
import { isActionError } from "@/lib/actions";
import { ORDER_STATUS_FLOW, ORDER_STATUS_LABELS } from "@/lib/constants";
import type { AdminOrdersPage } from "@/lib/order";
import type { Order, OrderStatus } from "@/lib/types";
import { addedVat, cn, formatPrice, PRODUCT_IMAGE_FALLBACK } from "@/lib/utils";
import {
  createColumnHelper,
  rowExpandingFeature,
  rowPaginationFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { buildQuery } from "@/lib/url-params";
import { ChevronDown, Loader2, Search } from "lucide-react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { DataTable, EmptyState, StatusPill, StatusTabs, TablePagination, useUrlPagination } from "./data-table";

const features = tableFeatures({ rowPaginationFeature, rowExpandingFeature });
const column = createColumnHelper<typeof features, Order>();

const dateFormat = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const itemCount = (order: Order) => order.items.reduce((n, i) => n + i.quantity, 0);

const columns = column.columns([
  column.display({
    id: "expand",
    header: () => <span className="sr-only">Details</span>,
    cell: ({ row }) => (
      <button
        type="button"
        onClick={() => row.toggleExpanded()}
        aria-expanded={row.getIsExpanded()}
        aria-label={`${row.getIsExpanded() ? "Hide" : "Show"} details for order ${row.original.orderNumber}`}
        className="grid size-7 place-content-center rounded-full text-stone-500 transition hover:bg-stone-100 hover:text-font"
      >
        <ChevronDown size={16} className={cn("transition-transform", row.getIsExpanded() && "rotate-180")} />
      </button>
    ),
  }),
  column.accessor("orderNumber", {
    header: "Order",
    cell: ({ row }) => (
      <div className="whitespace-nowrap">
        <p className="font-medium text-font">{row.original.orderNumber}</p>
        <p className="text-xs text-stone-500">{dateFormat.format(new Date(row.original.createdAt))}</p>
      </div>
    ),
  }),
  column.accessor("email", {
    header: "Customer",
    cell: ({ row }) => {
      return (
        <div className="min-w-40">
          <p className="truncate text-font">{row.original.shippingAddress.name}</p>
          <p className="truncate text-xs text-stone-500">{row.original.email}</p>
        </div>
      );
    },
  }),
  column.accessor((order) => itemCount(order), {
    id: "items",
    header: "Items",
    cell: ({ getValue }) => <span className="tabular-nums text-stone-600">{getValue()}</span>,
  }),
  column.accessor("total", {
    header: "Total",
    cell: ({ getValue }) => <span className="font-medium whitespace-nowrap tabular-nums">{formatPrice(getValue())}</span>,
  }),
  column.accessor("paymentStatus", {
    header: "Payment",
    cell: ({ getValue }) => <StatusPill status={getValue()} />,
  }),
  column.accessor("status", {
    header: "Status",
    cell: ({ row }) => <StatusControl order={row.original} />,
  }),
]);

/* ─────────────────────────── Status control ─────────────────────────── */

function StatusControl({ order }: { order: Order }) {
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const next: readonly OrderStatus[] = ORDER_STATUS_FLOW[order.status];

  function apply(status: OrderStatus) {
    setError(null);
    setConfirmCancel(false);
    startSaving(async () => {
      try {
        // On success the action refreshes the "orders" data, so this row re-renders with the new status.
        const result = await updateOrderStatusAction(order.id, status);
        if (isActionError(result)) setError(result.error);
      } catch {
        setError("Couldn't update the order. Please try again.");
      }
    });
  }

  return (
    <div className="flex min-w-44 flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <StatusPill status={order.status} label={ORDER_STATUS_LABELS[order.status]} />
        {saving && <Loader2 size={14} className="animate-spin text-stone-400" aria-label="Saving" />}
      </div>

      {next.length > 0 && !confirmCancel && (
        <select
          aria-label={`Update status of order ${order.orderNumber}`}
          value=""
          disabled={saving}
          onChange={(e) => {
            const status = e.target.value as OrderStatus;
            if (status === "cancelled") setConfirmCancel(true);
            else if (status) apply(status);
          }}
          className="h-8 w-fit rounded-lg border border-stone-200 bg-background px-2 text-xs text-stone-600 outline-secondary disabled:opacity-50"
        >
          <option value="">Move to…</option>
          {next.map((status) => (
            <option key={status} value={status}>
              {ORDER_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      )}

      {confirmCancel && (
        <div className="flex items-center gap-2 text-xs">
          <span className="text-stone-600">Cancel order?</span>
          <button type="button" onClick={() => apply("cancelled")} className="font-medium text-red-600 hover:underline">
            Yes, cancel
          </button>
          <button type="button" onClick={() => setConfirmCancel(false)} className="text-stone-500 hover:underline">
            Keep
          </button>
        </div>
      )}

      {error && <p role="alert" className="max-w-56 text-xs text-red-600">{error}</p>}
    </div>
  );
}

/* ─────────────────────────── Expanded details ─────────────────────────── */

function OrderDetails({ order }: { order: Order }) {
  const a = order.shippingAddress;
  return (
    <div className="grid gap-5 rounded-xl border border-stone-200 bg-background p-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div>
        <p className="mb-2 text-xs font-medium tracking-wide text-stone-500 uppercase">Items</p>
        <ul className="divide-y divide-stone-100">
          {order.items.map((item, i) => (
            <li key={`${item.productId}-${item.variantId ?? i}`} className="flex items-center gap-3 py-2">
              <div className="relative size-10 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
                <Image src={item.mediaUrl || PRODUCT_IMAGE_FALLBACK} alt="" fill sizes="40px" className="object-cover" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-font">{item.title}</p>
                <p className="text-xs text-stone-500">
                  {item.variantLabel && item.variantLabel !== "Default" ? `${item.variantLabel} · ` : ""}
                  {formatPrice(item.unitPrice)} × {item.quantity}
                </p>
              </div>
              <p className="text-sm font-medium tabular-nums">{formatPrice(item.unitPrice * item.quantity)}</p>
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-1 border-t border-stone-100 pt-3 text-sm">
          <SummaryRow label="Subtotal" value={formatPrice(order.subtotal)} />
          <SummaryRow
            label={`Shipping (${order.shippingMethod.name})`}
            value={order.shippingFee === 0 ? "Free" : formatPrice(order.shippingFee)}
          />
          {/* Only older orders had VAT added on top; current prices already include it. */}
          {addedVat(order) > 0 && <SummaryRow label="VAT" value={formatPrice(addedVat(order))} />}
          <SummaryRow label="Total" value={formatPrice(order.total)} strong />
        </dl>
      </div>

      <div className="space-y-4 text-sm">
        {order.fulfillment === "pickup" ? (
          <div>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-stone-500 uppercase">Store pickup</p>
            <p className="leading-relaxed text-stone-700">
              {a.name} will collect this order from the shop.
              <br />
              <span className="text-stone-500">&quot;Shipped&quot; tells them it&apos;s ready; &quot;Delivered&quot; means it was collected.</span>
            </p>
          </div>
        ) : (
          <div>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-stone-500 uppercase">Ship to</p>
            <address className="leading-relaxed text-stone-700 not-italic">
              {a.name}
              <br />
              {a.address}
              <br />
              {a.city}, {a.region}
            </address>
          </div>
        )}
        <div>
          <p className="mb-1.5 text-xs font-medium tracking-wide text-stone-500 uppercase">Contact</p>
          <p className="text-stone-700">{order.email}</p>
          <p className="text-stone-700">{a.phone}</p>
        </div>
      </div>
    </div>
  );
}

function SummaryRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong ? "font-semibold text-font" : "text-stone-500")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

/* ─────────────────────────────── Page ─────────────────────────────── */

const STATUS_TABS: { value: OrderStatus | undefined; label: string }[] = [
  { value: undefined, label: "All" },
  ...(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((value) => ({ value, label: ORDER_STATUS_LABELS[value] })),
];

const EMPTY: Order[] = [];

type Props = {
  data: AdminOrdersPage | null;
  page: number;
  pageSize: number;
  status?: OrderStatus;
  /** Order ID search (full or partial). */
  query?: string;
};

export default function AdminOrdersPage({ data, page, pageSize, status, query }: Props) {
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
  });

  if (!data) {
    return <p className="mt-10 text-center text-sm text-stone-500">Orders couldn&apos;t be loaded. Refresh to try again.</p>;
  }

  const noOrdersYet = Object.values(data.counts).every((n) => !n);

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
            placeholder="Search by order ID, e.g. TG-261201-4F2A9C"
            aria-label="Search orders by order ID"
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
        renderExpanded={(row) => <OrderDetails order={row.original} />}
        empty={
          noOrdersYet ? (
            <EmptyState title="No customer orders yet" message="Once customers start placing orders, they will appear here." />
          ) : query ? (
            <EmptyState
              title={`No orders matching "${query}"`}
              message={status ? "Check the order ID, or search across all statuses." : "Check the order ID and try again. Part of it, like the last 6 characters, works too."}
            />
          ) : (
            <EmptyState title="No orders with this status" message="Pick another status to see more orders." />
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
