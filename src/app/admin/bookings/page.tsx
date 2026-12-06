import AdminBookingsPage from "@/components/admin/admin-bookings-page";
import AdminPageShell from "@/components/admin/admin-page-shell";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { verifyUser } from "@/lib/auth";
import { getAdminBookings } from "@/lib/booking";
import { ADMIN_PAGE_SIZE, BOOKING_STATUSES } from "@/lib/constants";
import { getStoreSettings } from "@/lib/settings";
import type { PageSearchParams } from "@/lib/types";
import { parseEnum, parsePage, parseText } from "@/lib/url-params";
import { Suspense } from "react";

export default function Bookings({ searchParams }: PageSearchParams) {
  return (
    <AdminPageShell showAddButton={false}>
      <Suspense fallback={<TableSkeleton />}>
        <BookingsView searchParams={searchParams} />
      </Suspense>
    </AdminPageShell>
  );
}

async function BookingsView({ searchParams }: PageSearchParams) {
  const params = await searchParams;
  const page = parsePage(params.page);
  const status = parseEnum(params.status, BOOKING_STATUSES);
  const query = parseText(params.q, 40);

  const session = await verifyUser(true);
  const isAdmin = session?.role === "admin";
  // Not cached: overdue unpaid bookings are cancelled before the list is read.
  const [data, settings] = await Promise.all([
    isAdmin ? getAdminBookings({ page, pageSize: ADMIN_PAGE_SIZE, status, query }).catch((error) => {
      console.error("getAdminBookings failed:", error);
      return null;
    }) : null,
    getStoreSettings(),
  ]);

  return (
    <AdminBookingsPage
      data={data}
      page={page}
      pageSize={ADMIN_PAGE_SIZE}
      status={status}
      query={query}
      hasBank={!!settings.bank}
    />
  );
}
