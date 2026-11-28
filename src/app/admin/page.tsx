import AdminPageUI from "@/components/admin/admin-page";
import { getUser } from "@/lib/user";

export default async function AdminPage() {
  const user = await getUser();

  return <AdminPageUI user={user} />
}
