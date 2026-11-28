import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/reset-password-form";
import type { PageSearchParams } from "@/lib/types";

export const metadata: Metadata = { title: "Reset password · Terms Gadgets" };

/** Destination of the link in the password-reset email: /reset-password?token=… */
export default function ResetPasswordPage({ searchParams }: PageSearchParams) {
  return (
    <main className="flex flex-1 items-center justify-center bg-font-light/20 px-4 py-16">
      <div className="w-full max-w-md rounded-2xl bg-background p-8 shadow-xl">
        <Link href="/" className="font-title text-xl">Terms Gadgets</Link>
        <h1 className="mt-6 font-title text-2xl">Choose a new password</h1>
        <Suspense fallback={<div className="mt-6 h-48 animate-pulse rounded-xl bg-font-light/40" />}>
          <TokenForm searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function TokenForm({ searchParams }: PageSearchParams) {
  const { token } = await searchParams;
  return <ResetPasswordForm token={typeof token === "string" ? token : ""} />;
}
