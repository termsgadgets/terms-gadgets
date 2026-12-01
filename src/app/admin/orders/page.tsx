import AdminOrdersPage from "@/components/admin/admin-orders-page";
import AdminPageShell from "@/components/admin/admin-page-shell";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { ADMIN_PAGE_SIZE, ORDER_STATUS_FLOW } from "@/lib/constants";
import { getAdminOrders } from "@/lib/order";
import type { OrderStatus, PageSearchParams } from "@/lib/types";
import { parseEnum, parsePage, parseText } from "@/lib/url-params";
import { Suspense } from "react";

const ORDER_STATUSES = Object.keys(ORDER_STATUS_FLOW) as OrderStatus[];

export default function Orders({ searchParams }: PageSearchParams) {
  return (
    <AdminPageShell showAddButton={false}>
      <Suspense fallback={<TableSkeleton />}>
        <OrdersView searchParams={searchParams} />
      </Suspense>
    </AdminPageShell>
  );
}

async function OrdersView({ searchParams }: PageSearchParams) {
  const params = await searchParams;
  const page = parsePage(params.page);
  const status = parseEnum(params.status, ORDER_STATUSES);
  const query = parseText(params.q, 40);

  const result = await getAdminOrders({ page, pageSize: ADMIN_PAGE_SIZE, status, query });

  return <AdminOrdersPage data={result} page={page} pageSize={ADMIN_PAGE_SIZE} status={status} query={query} />;
}
