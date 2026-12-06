import { EditServicePage } from "@/components/admin/add-new-service-page";
import AdminPageShell from "@/components/admin/admin-page-shell";
import { getAdminService } from "@/lib/service";
import Link from "next/link";
import { Suspense } from "react";

export default function EditService({ params }: PageProps<"/admin/services/[id]/edit">) {
  return (
    <AdminPageShell showAddButton={false}>
      <Suspense fallback={<div className="mx-auto mt-6 h-64 max-w-2xl animate-pulse rounded-2xl bg-stone-100" />}>
        <EditServiceView params={params} />
      </Suspense>
    </AdminPageShell>
  );
}

async function EditServiceView({ params }: Pick<PageProps<"/admin/services/[id]/edit">, "params">) {
  const { id } = await params;
  const service = await getAdminService(id);

  if (!service) {
    return (
      <div className="mt-24 flex flex-col items-center gap-2 text-center">
        <p className="font-title text-xl">Service not found</p>
        <p className="text-sm text-stone-500">It may have been deleted.</p>
        <Link href="/admin/services" className="mt-4 rounded-full bg-primary px-5 py-2.5 text-[13px] font-medium text-font-light">
          Back to services
        </Link>
      </div>
    );
  }

  // Keyed by id only, so a save doesn't remount the form and hide the "saved" message.
  return <EditServicePage key={service.id} service={service} />;
}
