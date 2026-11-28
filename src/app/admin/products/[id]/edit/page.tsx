import { EditProductPage } from "@/components/admin/add-new-product-page";
import AdminPageShell from "@/components/admin/admin-page-shell";
import { getAdminProduct, getCollections } from "@/lib/product";
import Link from "next/link";
import { Suspense } from "react";

export default function EditProduct({ params }: PageProps<"/admin/products/[id]/edit">) {
  return (
    <AdminPageShell showAddButton={false}>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-2xl bg-stone-100" />}>
        <EditProductView params={params} />
      </Suspense>
    </AdminPageShell>
  );
}

async function EditProductView({ params }: Pick<PageProps<"/admin/products/[id]/edit">, "params">) {
  const { id } = await params;
  const [product, collections] = await Promise.all([getAdminProduct(id), getCollections()]);

  if (!product) {
    return (
      <div className="mt-24 flex flex-col items-center gap-2 text-center">
        <p className="font-title text-xl">Product not found</p>
        <p className="text-sm text-stone-500">It may have been deleted.</p>
        <Link href="/admin/products" className="mt-4 rounded-full bg-primary px-5 py-2.5 text-[13px] font-medium text-font-light">
          Back to products
        </Link>
      </div>
    );
  }

  // Keyed by id only: after a save the form already shows the saved values, and
  // remounting would drop the "Changes saved" message.
  return <EditProductPage key={product.id} product={product} collections={collections} />;
}
