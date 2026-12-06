"use client";

import { deleteServiceAction } from "@/app/actions/services";
import { isActionError } from "@/lib/actions";
import { SERVICE_MODE_LABELS } from "@/lib/constants";
import type { Service } from "@/lib/types";
import { cn, formatServicePrice } from "@/lib/utils";
import {
  createColumnHelper,
  createPaginatedRowModel,
  rowPaginationFeature,
  tableFeatures,
  useTable,
  type PaginationState,
} from "@tanstack/react-table";
import { Briefcase, Edit2, Trash } from "iconsax-reactjs";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { DataTable, EmptyState, StatusPill, TablePagination } from "./data-table";

// Services are few, so they're loaded at once and paginated in the browser.
const features = tableFeatures({ rowPaginationFeature, paginatedRowModel: createPaginatedRowModel() });
const column = createColumnHelper<typeof features, Service>();

const columns = column.columns([
  column.accessor("title", {
    header: "Service",
    cell: ({ row }) => (
      <div className="flex min-w-56 items-center gap-3">
        <div className="grid size-11 shrink-0 place-content-center overflow-hidden rounded-lg border border-stone-200 bg-stone-50 text-stone-300">
          {row.original.mediaUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={row.original.mediaUrl} alt="" className="size-11 object-cover" />
          ) : (
            <Briefcase size={18} />
          )}
        </div>
        <div className="min-w-0">
          <Link href={`/admin/services/${row.original.id}/edit`} className="font-medium text-font hover:underline">
            {row.original.title}
          </Link>
          {row.original.duration && <p className="text-xs text-stone-500">{row.original.duration}</p>}
        </div>
      </div>
    ),
  }),
  column.accessor("price", {
    header: "Price",
    cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{formatServicePrice(row.original)}</span>,
  }),
  column.accessor("modes", {
    header: "Where",
    cell: ({ getValue }) => (
      <div className="flex flex-wrap gap-1">
        {getValue().map((mode) => (
          <span key={mode} className="rounded-full bg-stone-100 px-2 py-0.5 text-xs whitespace-nowrap text-stone-600">
            {SERVICE_MODE_LABELS[mode]}
          </span>
        ))}
      </div>
    ),
  }),
  column.accessor("status", {
    header: "Status",
    cell: ({ getValue }) => (
      <StatusPill status={getValue() === "active" ? "active" : "inactive"} label={getValue() === "active" ? "Shown" : "Hidden"} />
    ),
  }),
  column.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row }) => <DeleteService service={row.original} />,
  }),
]);

function DeleteService({ service }: { service: Service }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, startDelete] = useTransition();

  function remove() {
    setError(null);
    startDelete(async () => {
      try {
        const result = await deleteServiceAction(service.id);
        if (isActionError(result)) setError(result.error);
      } catch {
        setError("Couldn't delete. Please try again.");
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1 text-xs">
      {deleting ? (
        <Loader2 size={16} className="animate-spin text-stone-400" aria-label="Deleting" />
      ) : confirming ? (
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span className="text-stone-600">Delete? Existing bookings are kept.</span>
          <button type="button" onClick={remove} className="font-medium text-red-600 hover:underline">
            Delete
          </button>
          <button type="button" onClick={() => setConfirming(false)} className="text-stone-500 hover:underline">
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex items-center">
          <Link
            href={`/admin/services/${service.id}/edit`}
            aria-label={`Edit ${service.title}`}
            className="rounded-full p-2 text-stone-400 transition hover:bg-stone-100 hover:text-font"
          >
            <Edit2 size={16} />
          </Link>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`Delete ${service.title}`}
            className="rounded-full p-2 text-stone-400 transition hover:bg-red-50 hover:text-red-600"
          >
            <Trash size={16} />
          </button>
        </div>
      )}
      {error && <p role="alert" className="text-red-600">{error}</p>}
    </div>
  );
}

const EMPTY: Service[] = [];

export default function AdminServicesPage({ services }: { services: Service[] | null }) {
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });

  const table = useTable({
    features,
    columns,
    data: services ?? EMPTY,
    state: { pagination },
    onPaginationChange: setPagination,
    // Stay on a valid page after a delete shrinks the list.
    autoResetPageIndex: false,
    getRowId: (row) => row.id,
  });

  if (!services) {
    return <p className="mt-10 text-center text-sm text-stone-500">Services couldn&apos;t be loaded. Refresh to try again.</p>;
  }

  return (
    <div className="mt-6">
      <p className="mb-4 max-w-2xl text-sm text-stone-500">
        Services customers can book from the store, like repairs or setup. Bookings come in under{" "}
        <Link href="/admin/bookings" className="text-font underline underline-offset-4">
          Bookings
        </Link>
        , where you confirm the date and set the final price before the customer pays.
      </p>

      <DataTable
        table={table}
        className={cn(services.length === 0 && "border-dashed")}
        empty={
          <EmptyState
            title="No services yet"
            message="Add the services you offer, with prices, so customers can book them."
            action={
              <Link href="/admin/services/new" className="rounded-full bg-primary px-5 py-2.5 text-[13px] font-medium text-font-light">
                Add a service
              </Link>
            }
          />
        }
      />

      {services.length > pagination.pageSize && (
        <TablePagination
          pageIndex={table.state.pagination.pageIndex}
          pageSize={pagination.pageSize}
          pageCount={table.getPageCount()}
          total={services.length}
          canPrevious={table.getCanPreviousPage()}
          canNext={table.getCanNextPage()}
          onPrevious={() => table.previousPage()}
          onNext={() => table.nextPage()}
        />
      )}
    </div>
  );
}
