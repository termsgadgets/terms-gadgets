import AdminPageShell from "@/components/admin/admin-page-shell";
import AdminSettingsPage from "@/components/admin/admin-settings-page";
import { getStoreSettings } from "@/lib/settings";
import { Suspense } from "react";

export default function Settings() {
  return (
    <AdminPageShell showAddButton={false}>
      <Suspense fallback={<div className="mx-auto mt-6 h-72 max-w-3xl animate-pulse rounded-2xl bg-stone-100" />}>
        <SettingsView />
      </Suspense>
    </AdminPageShell>
  );
}

async function SettingsView() {
  const settings = await getStoreSettings();
  return <AdminSettingsPage settings={settings} />;
}
