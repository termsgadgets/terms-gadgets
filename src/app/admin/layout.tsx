import AdminShell from "@/components/admin/admin-shell";
import { getUser } from "@/lib/user";
import type { Metadata, Viewport } from "next";
import { ReactNode, Suspense } from "react";

/**
 * Admin-only web app manifest: lets admins install the dashboard (needed for push
 * notifications on iPhone/iPad). Linked only from /admin pages, so the storefront
 * isn't installable. Scope "/admin" keeps the installed app inside the admin.
 */
export const metadata: Metadata = {
  manifest: "/admin.webmanifest",
  appleWebApp: { capable: true, title: "TG Admin", statusBarStyle: "black" },
  icons: { apple: "/admin-icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
};

async function AdminContent({ children }: { children: ReactNode }) {
  const user = await getUser();

  return (
    <AdminShell user={user}>
      {children}
    </AdminShell>
  );
}

export default function AdminLayout({
  children
}: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <AdminContent>{children}</AdminContent>
    </Suspense>
  )
}
