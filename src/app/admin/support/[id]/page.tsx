import AdminPageShell from "@/components/admin/admin-page-shell";
import AdminTicketPage from "@/components/admin/admin-ticket-page";
import { getAdminTicket } from "@/lib/support";
import Link from "next/link";
import { Suspense } from "react";

type Props = { params: Promise<{ id: string }> };

export default function SupportTicket({ params }: Props) {
  return (
    <AdminPageShell showAddButton={false}>
      <Suspense fallback={<div className="mx-auto mt-6 h-96 max-w-6xl animate-pulse rounded-2xl bg-stone-100" />}>
        <TicketView params={params} />
      </Suspense>
    </AdminPageShell>
  );
}

async function TicketView({ params }: Props) {
  const { id } = await params;
  const ticket = await getAdminTicket(id);

  if (!ticket) {
    return (
      <div className="mt-24 flex flex-col items-center gap-2 text-center">
        <p className="font-title text-xl">Ticket not found</p>
        <p className="text-sm text-stone-500">It may have been removed, or the link is wrong.</p>
        <Link href="/admin/support" className="mt-4 rounded-full bg-primary px-5 py-2.5 text-[13px] font-medium text-font-light">
          Back to support
        </Link>
      </div>
    );
  }

  return <AdminTicketPage key={ticket.id} ticket={ticket} />;
}
