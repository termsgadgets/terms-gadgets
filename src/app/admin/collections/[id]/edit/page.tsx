import { EditCollectionPage } from "@/components/admin/add-new-collection-page";
import AdminPageShell from "@/components/admin/admin-page-shell";
import { getAdminCollection } from "@/lib/collection";
import Link from "next/link";
import { Suspense } from "react";

export default function EditCollection({ params }: PageProps<"/admin/collections/[id]/edit">) {
  return (
    <AdminPageShell showAddButton={false}>
      <Suspense fallback={<div className="mx-auto mt-6 h-64 max-w-2xl animate-pulse rounded-2xl bg-stone-100" />}>
        <EditCollectionView params={params} />
      </Suspense>
    </AdminPageShell>
  );
}

async function EditCollectionView({ params }: Pick<PageProps<"/admin/collections/[id]/edit">, "params">) {
  const { id } = await params;
  const collection = await getAdminCollection(id);

  if (!collection) {
    return (
      <div className="mt-24 flex flex-col items-center gap-2 text-center">
        <p className="font-title text-xl">Collection not found</p>
        <p className="text-sm text-stone-500">It may have been deleted.</p>
        <Link href="/admin/collections" className="mt-4 rounded-full bg-primary px-5 py-2.5 text-[13px] font-medium text-font-light">
          Back to collections
        </Link>
      </div>
    );
  }

  // Keyed by id only, so a save doesn't remount the form and hide the "saved" message.
  return <EditCollectionPage key={collection.id} collection={collection} />;
}
