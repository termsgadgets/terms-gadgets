import AdminPageShell from "@/components/admin/admin-page-shell";
import AdminSupportPage from "@/components/admin/admin-support-page";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { ADMIN_PAGE_SIZE, SUPPORT_STATUSES } from "@/lib/constants";
import { getAdminTickets } from "@/lib/support";
import type { PageSearchParams } from "@/lib/types";
import { parseEnum, parsePage } from "@/lib/url-params";
import { Suspense } from "react";

export default function Support({ searchParams }: PageSearchParams) {
  return (
    <AdminPageShell showAddButton={false}>
      <Suspense fallback={<TableSkeleton />}>
        <SupportView searchParams={searchParams} />
      </Suspense>
    </AdminPageShell>
  );
}

async function SupportView({ searchParams }: PageSearchParams) {
  const params = await searchParams;
  const page = parsePage(params.page);
  const status = parseEnum(params.status, SUPPORT_STATUSES);

  const result = await getAdminTickets({ page, pageSize: ADMIN_PAGE_SIZE, status });

  return <AdminSupportPage data={result} page={page} pageSize={ADMIN_PAGE_SIZE} status={status} />;
}
