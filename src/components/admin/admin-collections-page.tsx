"use client";

import { deleteCollectionAction } from "@/app/actions/collections";
import { isActionError } from "@/lib/actions";
import type { AdminCollection } from "@/lib/collection";
import { cn } from "@/lib/utils";
import {
  createColumnHelper,
  createPaginatedRowModel,
  rowPaginationFeature,
  tableFeatures,
  useTable,
  type PaginationState,
} from "@tanstack/react-table";
import { Edit2, Gallery, Trash } from "iconsax-reactjs";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { DataTable, EmptyState, TablePagination } from "./data-table";

// Collections are few, so they're loaded at once and paginated in the browser.
const features = tableFeatures({ rowPaginationFeature, paginatedRowModel: createPaginatedRowModel() });
const column = createColumnHelper<typeof features, AdminCollection>();

const dateFormat = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric" });

const columns = column.columns([
  column.accessor("label", {
    header: "Collection",
    cell: ({ row }) => (
      <div className="flex min-w-48 items-center gap-3">
        <div className="grid size-11 shrink-0 place-content-center overflow-hidden rounded-lg border border-stone-200 bg-stone-50 text-stone-300">
          {row.original.mediaUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={row.original.mediaUrl} alt="" className="size-11 object-cover" />
          ) : (
            <Gallery size={18} />
          )}
        </div>
        <Link href={`/admin/collections/${row.original.id}/edit`} className="font-medium text-font hover:underline">
          {row.original.label}
        </Link>
      </div>
    ),
  }),
  column.accessor("slug", {
    header: "Slug",
    cell: ({ getValue }) => <code className="rounded bg-stone-100 px-1.5 py-0.5 text-xs text-stone-600">{getValue()}</code>,
  }),
  column.accessor("productCount", {
    header: "Products",
    cell: ({ getValue }) => (
      <span className="tabular-nums text-stone-600">
        {getValue()} {getValue() === 1 ? "product" : "products"}
      </span>
    ),
  }),
  column.accessor("createdAt", {
    header: "Created",
    cell: ({ getValue }) => <span className="whitespace-nowrap text-stone-500">{dateFormat.format(new Date(getValue()))}</span>,
  }),
  column.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row }) => <DeleteCollection collection={row.original} />,
  }),
]);

function DeleteCollection({ collection }: { collection: AdminCollection }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, startDelete] = useTransition();

  function remove() {
    setError(null);
    startDelete(async () => {
      try {
        const result = await deleteCollectionAction(collection.id);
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
          <span className="text-stone-600">
            Delete{collection.productCount > 0 ? ` (removes it from ${collection.productCount} product${collection.productCount === 1 ? "" : "s"})` : ""}?
          </span>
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
            href={`/admin/collections/${collection.id}/edit`}
            aria-label={`Edit ${collection.label}`}
            className="rounded-full p-2 text-stone-400 transition hover:bg-stone-100 hover:text-font"
          >
            <Edit2 size={16} />
          </Link>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`Delete ${collection.label}`}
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

const EMPTY: AdminCollection[] = [];

export default function AdminCollectionsPage({ collections }: { collections: AdminCollection[] | null }) {
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });

  const table = useTable({
    features,
    columns,
    data: collections ?? EMPTY,
    state: { pagination },
    onPaginationChange: setPagination,
    // Stay on a valid page after a delete shrinks the list.
    autoResetPageIndex: false,
    getRowId: (row) => row.id,
  });

  if (!collections) {
    return <p className="mt-10 text-center text-sm text-stone-500">Collections couldn&apos;t be loaded. Refresh to try again.</p>;
  }

  return (
    <div className="mt-6">
      <p className="mb-4 max-w-2xl text-sm text-stone-500">
        Collections group products across categories (e.g. &ldquo;Budget Friendly&rdquo;). They appear as filters and in the
        store&apos;s hero section.
      </p>

      <DataTable
        table={table}
        className={cn(collections.length === 0 && "border-dashed")}
        empty={
          <EmptyState
            title="No collections yet"
            message="Create a collection to group related products."
            action={
              <Link href="/admin/collections/new" className="rounded-full bg-primary px-5 py-2.5 text-[13px] font-medium text-font-light">
                Add a collection
              </Link>
            }
          />
        }
      />

      {collections.length > pagination.pageSize && (
        <TablePagination
          pageIndex={table.state.pagination.pageIndex}
          pageSize={pagination.pageSize}
          pageCount={table.getPageCount()}
          total={collections.length}
          canPrevious={table.getCanPreviousPage()}
          canNext={table.getCanNextPage()}
          onPrevious={() => table.previousPage()}
          onNext={() => table.nextPage()}
        />
      )}
    </div>
  );
}
