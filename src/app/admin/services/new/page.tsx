import AddNewServicePage from "@/components/admin/add-new-service-page";
import AdminPageShell from "@/components/admin/admin-page-shell";

export default function AddNewService() {
  return (
    <AdminPageShell showAddButton={false}>
      <AddNewServicePage />
    </AdminPageShell>
  );
}
