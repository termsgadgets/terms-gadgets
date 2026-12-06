"use client";

import { deleteProductAction } from "@/app/actions/products";
import { isActionError } from "@/lib/actions";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import type { AdminProductsPage } from "@/lib/product";
import type { Product, ProductStatus } from "@/lib/types";
import { buildQuery } from "@/lib/url-params";
import { cn, formatPrice, productImage } from "@/lib/utils";
import { createColumnHelper, rowPaginationFeature, tableFeatures, useTable } from "@tanstack/react-table";
import { Edit2, Trash } from "iconsax-reactjs";
import { Loader2, Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { DataTable, EmptyState, StatusPill, StatusTabs, TablePagination, useUrlPagination } from "./data-table";

const features = tableFeatures({ rowPaginationFeature });
const column = createColumnHelper<typeof features, Product>();

const categoryName = (id: string | null) => (id ? (PRODUCT_CATEGORIES.find((c) => c.id === id)?.name ?? id) : "—");
const dateFormat = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric" });

const columns = column.columns([
  column.accessor("title", {
    header: "Product",
    cell: ({ row }) => {
      const product = row.original;
      return (
        <div className="flex min-w-56 items-center gap-3">
          <div className="relative size-11 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
            <Image src={productImage(product)} alt="" fill sizes="44px" className="object-cover" />
          </div>
          <div className="min-w-0">
            <Link href={`/admin/products/${product.id}/edit`} className="block truncate font-medium text-font hover:underline">
              {product.title}
            </Link>
            <p className="truncate text-xs text-stone-500">
              {product.variants.length > 1 ? `${product.variants.length} options` : "Single option"}
              {product.collections.length > 0 && ` · ${product.collections.map((c) => c.label).join(", ")}`}
            </p>
          </div>
        </div>
      );
    },
  }),
  column.accessor("status", {
    header: "Status",
    cell: ({ getValue }) => <StatusPill status={getValue()} />,
  }),
  column.accessor("category", {
    header: "Category",
    cell: ({ getValue }) => <span className="whitespace-nowrap text-stone-600">{categoryName(getValue())}</span>,
  }),
  column.accessor("inventory", {
    header: "Stock",
    cell: ({ getValue }) => {
      const stock = getValue();
      return (
        <span
          className={cn(
            "whitespace-nowrap tabular-nums",
            stock === 0 ? "font-medium text-red-600" : stock <= 5 ? "text-amber-600" : "text-stone-600",
          )}
        >
          {stock === 0 ? "Sold out" : `${stock} in stock`}
        </span>
      );
    },
  }),
  column.accessor("price", {
    header: "Price",
    // 0 = a draft saved without a price.
    cell: ({ getValue }) => (
      <span className="font-medium whitespace-nowrap tabular-nums">{getValue() > 0 ? formatPrice(getValue()) : "—"}</span>
    ),
  }),
  column.accessor("createdAt", {
    header: "Added",
    cell: ({ getValue }) => (
      <span className="whitespace-nowrap text-stone-500">{dateFormat.format(new Date(getValue()))}</span>
    ),
  }),
  column.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row }) => <RowActions product={row.original} />,
  }),
]);

function RowActions({ product }: { product: Product }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, startDelete] = useTransition();

  function remove() {
    setError(null);
    startDelete(async () => {
      try {
        // On success the "products" data refreshes and this row disappears.
        const result = await deleteProductAction(product.id);
        if (isActionError(result)) {
          setError(result.error);
          setConfirming(false);
        }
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
          <span className="text-stone-600">Delete?</span>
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
            href={`/admin/products/${product.id}/edit`}
            aria-label={`Edit ${product.title}`}
            className="rounded-full p-2 text-stone-400 transition hover:bg-stone-100 hover:text-font"
          >
            <Edit2 size={16} />
          </Link>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`Delete ${product.title}`}
            className="rounded-full p-2 text-stone-400 transition hover:bg-red-50 hover:text-red-600"
          >
            <Trash size={16} />
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="max-w-60 text-right text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

const STATUS_TABS: { value: ProductStatus | undefined; label: string }[] = [
  { value: undefined, label: "All" },
  { value: "active", label: "Active" },
  { value: "draft", label: "Drafts" },
  { value: "inactive", label: "Inactive" },
];

const EMPTY: Product[] = [];

type Props = {
  data: AdminProductsPage | null;
  page: number;
  pageSize: number;
  status?: ProductStatus;
  query?: string;
};

export default function AdminProductPage({ data, page, pageSize, status, query }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [searching, startSearch] = useTransition();
  const params = { status, q: query, page: page > 1 ? String(page) : undefined };
  const { pagination, onPaginationChange, navigating } = useUrlPagination({ page, pageSize, params });

  const table = useTable({
    features,
    columns,
    data: data?.rows ?? EMPTY,
    // Pages come from the server; the table only tracks which one is shown.
    manualPagination: true,
    rowCount: data?.total ?? 0,
    state: { pagination },
    onPaginationChange,
    getRowId: (row) => row.id,
  });

  if (!data) {
    return <p className="mt-10 text-center text-sm text-stone-500">Products couldn&apos;t be loaded. Refresh to try again.</p>;
  }

  const storeIsEmpty = Object.values(data.counts).every((n) => !n);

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
            placeholder="Search by title"
            aria-label="Search products by title"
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
        empty={
          storeIsEmpty ? (
            <EmptyState
              title="Your store is empty"
              message="Add your first product to start selling."
              action={
                <Link
                  href="/admin/products/new"
                  className="rounded-full bg-primary px-5 py-2.5 text-[13px] font-medium text-font-light"
                >
                  Add a product
                </Link>
              }
            />
          ) : (
            <EmptyState title="No matching products" message="Try another search or status filter." />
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
