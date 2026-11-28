import AddNewProductPage from "@/components/admin/add-new-product-page";
import AdminPageShell from "@/components/admin/admin-page-shell";
import { getCollections } from "@/lib/product";
import { Suspense } from "react";

export default function AddNewProduct() {
  return (
    <AdminPageShell showAddButton={false}>
      <Suspense fallback={<div>Loading...</div>}>
        <NewProductView />
      </Suspense>
    </AdminPageShell>
  );
}

async function NewProductView() {
  const collections = await getCollections();
  return <AddNewProductPage collections={collections} />;
}
