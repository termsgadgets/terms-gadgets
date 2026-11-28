import AdminPageShell from "@/components/admin/admin-page-shell";
import AdminProductPage from "@/components/admin/admin-product-page";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { ADMIN_PAGE_SIZE, PRODUCT_STATUSES } from "@/lib/constants";
import { getAdminProducts } from "@/lib/product";
import { PageSearchParams } from "@/lib/types";
import { parseEnum, parsePage, parseText } from "@/lib/url-params";
import { Suspense } from "react";

export default function Products({ searchParams }: PageSearchParams) {
  return (
    <AdminPageShell addButtonRoute="/admin/products/new">
      <Suspense fallback={<TableSkeleton />}>
        <ProductView searchParams={searchParams} />
      </Suspense>
    </AdminPageShell>
  );
}

async function ProductView({ searchParams }: PageSearchParams) {
  const params = await searchParams;
  const page = parsePage(params.page);
  const status = parseEnum(params.status, PRODUCT_STATUSES);
  const query = parseText(params.q);

  const result = await getAdminProducts({ page, pageSize: ADMIN_PAGE_SIZE, status, query });

  return <AdminProductPage data={result} page={page} pageSize={ADMIN_PAGE_SIZE} status={status} query={query} />;
}
