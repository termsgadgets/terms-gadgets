import AddNewCollectionPage from "@/components/admin/add-new-collection-page";
import AdminPageShell from "@/components/admin/admin-page-shell";

export default function AddNewCollection() {
  return (
    <AdminPageShell showAddButton={false}>
      <AddNewCollectionPage />
    </AdminPageShell>
  );
}
