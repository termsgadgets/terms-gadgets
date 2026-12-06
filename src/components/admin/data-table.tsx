"use client";

import { buildQuery, type UrlParams } from "@/lib/url-params";
import { cn } from "@/lib/utils";
import type { PaginationState, ReactTable, Row, RowData, TableFeatures, Updater } from "@tanstack/react-table";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useTransition, type ReactNode } from "react";

/* ─────────────────────────────── Table ─────────────────────────────── */

export function DataTable<TFeatures extends TableFeatures, TData extends RowData>({
  table,
  empty,
  renderExpanded,
  isExpanded,
  className,
}: {
  table: ReactTable<TFeatures, TData>;
  /** Shown instead of rows when there are none. */
  empty: ReactNode;
  /** Optional detail panel rendered under a row when `isExpanded(row)` is true. */
  renderExpanded?: (row: Row<TFeatures, TData>) => ReactNode;
  isExpanded?: (row: Row<TFeatures, TData>) => boolean;
  className?: string;
}) {
  const rows = table.getRowModel().rows;
  const columnCount = table.getAllLeafColumns().length;

  return (
    <div className={cn("overflow-hidden rounded-2xl border border-stone-200 bg-background shadow-sm", className)}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id} className="border-b border-stone-200 bg-stone-50/80">
                {group.headers.map((header) => (
                  <th
                    key={header.id}
                    scope="col"
                    className="px-4 py-3 text-left text-xs font-medium tracking-wide whitespace-nowrap text-stone-500 uppercase"
                  >
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columnCount} className="px-4 py-16 text-center">
                  {empty}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const open = isExpanded?.(row) ?? false;
                return (
                  <Fragment key={row.id}>
                    <tr className={cn("border-b border-stone-100 transition-colors hover:bg-stone-50/70", open && "bg-stone-50/70")}>
                      {row.getAllCells().map((cell) => (
                        <td key={cell.id} className="px-4 py-3 align-middle">
                          <table.FlexRender cell={cell} />
                        </td>
                      ))}
                    </tr>
                    {open && renderExpanded && (
                      <tr className="border-b border-stone-200 bg-stone-50/70">
                        <td colSpan={columnCount} className="px-4 pt-1 pb-5">
                          {renderExpanded(row)}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────────────────────────── Pagination ───────────────────────────── */

/**
 * Controlled TanStack pagination state that lives in the URL (`?page=n`), for
 * server-paginated tables (`manualPagination`). Pass `pagination` as
 * `state.pagination` and `onPaginationChange` to `useTable`; `navigating` is
 * true while the next page loads.
 */
export function useUrlPagination({ page, pageSize, params }: { page: number; pageSize: number; params: UrlParams }) {
  const router = useRouter();
  const pathname = usePathname();
  const [navigating, startNavigation] = useTransition();
  const pagination: PaginationState = { pageIndex: page - 1, pageSize };

  function onPaginationChange(updater: Updater<PaginationState>) {
    const next = typeof updater === "function" ? updater(pagination) : updater;
    const target = next.pageIndex > 0 ? String(next.pageIndex + 1) : undefined;
    startNavigation(() => router.push(`${pathname}${buildQuery(params, { page: target })}`, { scroll: false }));
  }

  return { pagination, onPaginationChange, navigating };
}

/** Pagination footer; wire it to the table's pagination APIs. */
export function TablePagination({
  pageIndex,
  pageSize,
  pageCount,
  total,
  canPrevious,
  canNext,
  onPrevious,
  onNext,
  navigating,
}: {
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  total: number;
  canPrevious: boolean;
  canNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  navigating?: boolean;
}) {
  const from = total === 0 ? 0 : pageIndex * pageSize + 1;
  const to = Math.min((pageIndex + 1) * pageSize, total);

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-stone-500">
      <p aria-live="polite">
        {total === 0 ? "No results" : <>Showing <span className="font-medium text-font">{from}–{to}</span> of {total}</>}
      </p>
      <nav aria-label="Pagination" className="flex items-center gap-1">
        <PageButton onClick={onPrevious} disabled={!canPrevious || !!navigating} label="Previous page">
          <ChevronLeft size={16} />
        </PageButton>
        <span className="flex min-w-24 items-center justify-center gap-1.5 px-2 tabular-nums">
          {navigating && <Loader2 size={14} className="animate-spin" />}
          Page {Math.min(pageIndex + 1, Math.max(pageCount, 1))} of {Math.max(pageCount, 1)}
        </span>
        <PageButton onClick={onNext} disabled={!canNext || !!navigating} label="Next page">
          <ChevronRight size={16} />
        </PageButton>
      </nav>
    </div>
  );
}

function PageButton({ onClick, disabled, label, children }: { onClick: () => void; disabled: boolean; label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="grid size-8 place-content-center rounded-full border border-stone-200 bg-background text-font transition hover:border-primary disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/* ─────────────────────────────── Filters ─────────────────────────────── */

export function StatusTabs<T extends string>({
  tabs,
  active,
  counts,
  params,
}: {
  tabs: { value: T | undefined; label: string }[];
  active: T | undefined;
  counts: Partial<Record<T, number>>;
  params: UrlParams;
}) {
  const pathname = usePathname();
  const all = Object.values<number | undefined>(counts).reduce<number>((sum, n) => sum + (n ?? 0), 0);

  return (
    <div role="tablist" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
      {tabs.map((tab) => {
        const selected = tab.value === active;
        const count = tab.value ? (counts[tab.value] ?? 0) : all;
        return (
          <Link
            key={tab.label}
            role="tab"
            aria-selected={selected}
            href={`${pathname}${buildQuery(params, { status: tab.value, page: undefined })}`}
            scroll={false}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition",
              selected ? "border-primary bg-primary text-font-light" : "border-stone-200 bg-background text-stone-600 hover:border-stone-400",
            )}
          >
            {tab.label}
            <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", selected ? "bg-white/20" : "bg-stone-100")}>{count}</span>
          </Link>
        );
      })}
    </div>
  );
}

const PILL_STYLES: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  delivered: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  processing: "bg-sky-50 text-sky-700 ring-sky-200",
  shipped: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  unpaid: "bg-amber-50 text-amber-700 ring-amber-200",
  draft: "bg-stone-100 text-stone-600 ring-stone-200",
  inactive: "bg-stone-100 text-stone-600 ring-stone-200",
  cancelled: "bg-red-50 text-red-700 ring-red-200",
  failed: "bg-red-50 text-red-700 ring-red-200",
  refunded: "bg-stone-100 text-stone-600 ring-stone-200",
  // Support tickets
  open: "bg-amber-50 text-amber-700 ring-amber-200",
  answered: "bg-sky-50 text-sky-700 ring-sky-200",
  closed: "bg-stone-100 text-stone-600 ring-stone-200",
  // Service bookings
  requested: "bg-amber-50 text-amber-700 ring-amber-200",
  rescheduled: "bg-violet-50 text-violet-700 ring-violet-200",
  confirmed: "bg-sky-50 text-sky-700 ring-sky-200",
  completed: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  declined: "bg-red-50 text-red-700 ring-red-200",
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset whitespace-nowrap",
        PILL_STYLES[status] ?? "bg-stone-100 text-stone-600 ring-stone-200",
      )}
    >
      {label ?? status}
    </span>
  );
}

/** Empty-state block used inside tables. */
export function EmptyState({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <p className="font-title text-lg text-font">{title}</p>
      <p className="max-w-sm text-sm text-stone-500">{message}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
