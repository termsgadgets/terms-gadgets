"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPasswordAction } from "@/app/actions/password-reset";
import { isActionError } from "@/lib/actions";
import { Button, Field } from "./ui/form";

type State = { error?: string; done?: boolean };

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<State, FormData>(async (prev, data) => {
    try {
      const result = await resetPasswordAction(prev, data);
      return isActionError(result) ? { error: result.error } : { done: true };
    } catch {
      return { error: "Something went wrong. Please try again." };
    }
  }, {});

  if (state.done) {
    return (
      <div className="mt-4 space-y-6">
        <p className="text-sm text-font-light-muted">Your password has been changed. You can now sign in with it.</p>
        <Link href="/" className="inline-flex rounded-full bg-primary px-5 py-3 text-sm font-medium text-white">
          Back to the store
        </Link>
      </div>
    );
  }

  if (!token) {
    return (
      <p className="mt-4 text-sm text-font-light-muted">
        This link is missing its reset code. Request a new one from the sign-in window on the store.
      </p>
    );
  }

  return (
    <form action={action} className="mt-4 space-y-4">
      <p className="text-sm text-font-light-muted">Enter a new password for your account.</p>
      {state.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {state.error}
        </p>
      )}
      <input type="hidden" name="token" value={token} />
      <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={8} required hint="At least 8 characters." />
      <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      <Button type="submit" loading={pending} className="w-full">
        Update password
      </Button>
    </form>
  );
}
