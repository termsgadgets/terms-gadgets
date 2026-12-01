"use client";

import { SUPPORT_TOPICS } from "@/lib/constants";
import type { AdminTicketsPage } from "@/lib/support";
import type { SupportTicketStatus, SupportTicketSummary } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";
import { createColumnHelper, rowPaginationFeature, tableFeatures, useTable } from "@tanstack/react-table";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { DataTable, EmptyState, StatusPill, StatusTabs, TablePagination, useUrlPagination } from "./data-table";

/** Admin wording: what each status means for the team. */
export const ADMIN_TICKET_STATUS_LABELS: Record<SupportTicketStatus, string> = {
  open: "Needs reply",
  answered: "Awaiting customer",
  closed: "Closed",
};

const topicLabel = (id: string) => SUPPORT_TOPICS.find((t) => t.id === id)?.label ?? "Other";

const features = tableFeatures({ rowPaginationFeature });
const column = createColumnHelper<typeof features, SupportTicketSummary>();

const columns = column.columns([
  column.accessor("subject", {
    header: "Ticket",
    cell: ({ row }) => {
      const t = row.original;
      return (
        <div className="flex min-w-64 items-start gap-2.5">
          <span
            className={cn("mt-1.5 size-2 shrink-0 rounded-full", t.unread ? "bg-secondary" : "bg-transparent")}
            aria-label={t.unread ? "Unread" : undefined}
          />
          <div className="min-w-0">
            <Link
              href={`/admin/support/${t.id}`}
              className={cn("block truncate text-font hover:underline", t.unread ? "font-semibold" : "font-medium")}
            >
              {t.subject}
            </Link>
            <p className="truncate text-xs text-stone-500">
              {t.ticketNumber} · {topicLabel(t.topic)}
              {t.orderNumber && ` · ${t.orderNumber}`}
            </p>
            <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-stone-400">
              {t.lastMessageAuthor === "admin" ? "You: " : ""}
              {t.lastMessagePreview}
            </p>
          </div>
        </div>
      );
    },
  }),
  column.accessor("customerName", {
    header: "Customer",
    cell: ({ row }) => (
      <div className="min-w-40">
        <p className="truncate text-font">{row.original.customerName}</p>
        <p className="truncate text-xs text-stone-500">{row.original.customerEmail}</p>
      </div>
    ),
  }),
  column.accessor("status", {
    header: "Status",
    cell: ({ getValue }) => <StatusPill status={getValue()} label={ADMIN_TICKET_STATUS_LABELS[getValue()]} />,
  }),
  column.accessor("messageCount", {
    header: "Messages",
    cell: ({ getValue }) => <span className="tabular-nums text-stone-600">{getValue()}</span>,
  }),
  column.accessor("lastMessageAt", {
    header: "Last activity",
    cell: ({ row }) => (
      <div className="whitespace-nowrap">
        <p className="text-stone-600">{timeAgo(row.original.lastMessageAt)}</p>
        <p className="text-xs text-stone-400">{row.original.lastMessageAuthor === "admin" ? "by the team" : "by customer"}</p>
      </div>
    ),
  }),
]);

const STATUS_TABS: { value: SupportTicketStatus | undefined; label: string }[] = [
  { value: undefined, label: "All" },
  { value: "open", label: ADMIN_TICKET_STATUS_LABELS.open },
  { value: "answered", label: ADMIN_TICKET_STATUS_LABELS.answered },
  { value: "closed", label: ADMIN_TICKET_STATUS_LABELS.closed },
];

const EMPTY: SupportTicketSummary[] = [];

type Props = {
  data: AdminTicketsPage | null;
  page: number;
  pageSize: number;
  status?: SupportTicketStatus;
};

export default function AdminSupportPage({ data, page, pageSize, status }: Props) {
  const params = { status, page: page > 1 ? String(page) : undefined };
  const { pagination, onPaginationChange, navigating } = useUrlPagination({ page, pageSize, params });
  useLiveTicketList();

  const table = useTable({
    features,
    columns,
    data: data?.rows ?? EMPTY,
    manualPagination: true,
    rowCount: data?.total ?? 0,
    state: { pagination },
    onPaginationChange,
    getRowId: (row) => row.id,
  });

  if (!data) {
    return <p className="mt-10 text-center text-sm text-stone-500">Support tickets couldn&apos;t be loaded. Refresh to try again.</p>;
  }

  const noTicketsYet = Object.values(data.counts).every((n) => !n);

  return (
    <div className="mt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <StatusTabs tabs={STATUS_TABS} active={status} counts={data.counts} params={params} />
        {data.unread > 0 && (
          <p className="text-sm text-stone-600">
            <span className="mr-1.5 inline-block size-2 rounded-full bg-secondary align-middle" />
            {data.unread} unread {data.unread === 1 ? "ticket" : "tickets"}
          </p>
        )}
      </div>

      <DataTable
        table={table}
        className={cn(navigating && "opacity-60 transition-opacity")}
        empty={
          noTicketsYet ? (
            <EmptyState
              title="No support tickets yet"
              message="When customers contact support from their account, their tickets will appear here."
            />
          ) : (
            <EmptyState title="No tickets with this status" message="Pick another status to see more tickets." />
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

/** Keeps the list current: refreshes when a support push arrives, and every so often while visible. */
function useLiveTicketList() {
  const router = useRouter();

  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    const interval = setInterval(refresh, 15_000);
    document.addEventListener("visibilitychange", refresh);

    const onPush = (e: MessageEvent) => {
      if (e.data?.type === "admin-notification" && String(e.data.url ?? "").startsWith("/admin/support")) router.refresh();
    };
    navigator.serviceWorker?.addEventListener("message", onPush);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
      navigator.serviceWorker?.removeEventListener("message", onPush);
    };
  }, [router]);
}
