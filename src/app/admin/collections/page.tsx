import AdminCollectionsPage from "@/components/admin/admin-collections-page";
import AdminPageShell from "@/components/admin/admin-page-shell";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { getAdminCollections } from "@/lib/collection";
import { Suspense } from "react";

export default function Collections() {
  return (
    <AdminPageShell addButtonRoute="/admin/collections/new">
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <CollectionsView />
      </Suspense>
    </AdminPageShell>
  );
}

async function CollectionsView() {
  const collections = await getAdminCollections();
  return <AdminCollectionsPage collections={collections} />;
}
