import AdminPageShell from "@/components/admin/admin-page-shell";
import AdminServicesPage from "@/components/admin/admin-services-page";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { getAdminServices } from "@/lib/service";
import { Suspense } from "react";

export default function Services() {
  return (
    <AdminPageShell addButtonRoute="/admin/services/new">
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <ServicesView />
      </Suspense>
    </AdminPageShell>
  );
}

async function ServicesView() {
  const services = await getAdminServices();
  return <AdminServicesPage services={services} />;
}
