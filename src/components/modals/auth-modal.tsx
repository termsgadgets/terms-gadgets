"use client";

import { Eye, EyeOff, LogOut, MailCheck } from "lucide-react";
import { useActionState, useState } from "react";
import { loginAction, logoutAction, registerAction } from "@/app/actions/auth";
import { requestPasswordResetAction } from "@/app/actions/password-reset";
import { isActionError } from "@/lib/actions";
import { ACCOUNT_SECTIONS, AccountSectionView, type AccountSection } from "../account-panels";
import { useUI, type AuthView } from "../providers";
import { Button, Field } from "../ui/form";
import { Modal } from "../ui/modal";

const TITLES: Record<AuthView, string> = {
  login: "Welcome back",
  register: "Create an account",
  forgot: "Reset your password",
};

export function AuthModal() {
  const { modal, close, authView, user } = useUI();
  return (
    <Modal open={modal === "auth"} onClose={close} title={user ? "Your account" : TITLES[authView]}>
      <AuthBody />
    </Modal>
  );
}

function AuthBody() {
  const { user, authView: view, setAuthView: setView } = useUI();

  return (
    <>
      <div className="p-6">
        {user ? (
          <AccountView />
        ) : view === "login" ? (
          <LoginForm onSwitch={setView} />
        ) : view === "register" ? (
          <RegisterForm onSwitch={setView} />
        ) : (
          <ForgotForm onSwitch={setView} />
        )}
      </div>
      {!user && view !== "forgot" && (
        <p className="border-t border-font-light px-6 py-4 text-center text-xs text-font-light-muted">
          By continuing you agree to our{" "}
          <a href="#" className="underline">Terms</a> and{" "}
          <a href="#" className="underline">Privacy Policy</a>.
        </p>
      )}
    </>
  );
}

type FormState = { error?: string };

function LoginForm({ onSwitch }: { onSwitch: (v: AuthView) => void }) {
  const { completeAuth } = useUI();
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, data) => {
    try {
      const result = await loginAction(prev, data);
      if (isActionError(result)) return { error: result.error };
      completeAuth(result);
      return {};
    } catch {
      return { error: "Something went wrong. Please try again." };
    }
  }, {});

  return (
    <form action={action} className="space-y-4">
      <p className="text-sm text-font-light-muted">Sign in to check out faster and track your orders.</p>
      {state.error && <ErrorBox>{state.error}</ErrorBox>}
      <Field label="Email" name="email" type="email" autoComplete="email" required data-autofocus />
      <PasswordField autoComplete="current-password" />
      <div className="flex items-center justify-between text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="remember" className="size-4 accent-primary" /> Remember me
        </label>
        <button type="button" onClick={() => onSwitch("forgot")} className="text-secondary hover:underline">
          Forgot password?
        </button>
      </div>
      <Button type="submit" loading={pending} className="w-full">
        Sign in
      </Button>
      <p className="text-center text-sm text-font-light-muted">
        New here?{" "}
        <button type="button" onClick={() => onSwitch("register")} className="font-medium text-font hover:underline">
          Create an account
        </button>
      </p>
    </form>
  );
}

function RegisterForm({ onSwitch }: { onSwitch: (v: AuthView) => void }) {
  const { completeAuth } = useUI();
  // Validation (incl. "passwords match") happens in registerAction.
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, data) => {
    try {
      const result = await registerAction(prev, data);
      if (isActionError(result)) return { error: result.error };
      completeAuth(result);
      return {};
    } catch {
      return { error: "Something went wrong. Please try again." };
    }
  }, {});

  return (
    <form action={action} className="space-y-4">
      {state.error && <ErrorBox>{state.error}</ErrorBox>}
      <Field label="Full name" name="name" autoComplete="name" required data-autofocus />
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <PasswordField autoComplete="new-password" hint="At least 8 characters." minLength={8} />
      <PasswordField name="confirm" label="Confirm password" autoComplete="new-password" minLength={8} />
      <label className="flex items-start gap-2 text-sm text-font-light-muted">
        <input type="checkbox" name="newsletter" className="mt-0.5 size-4 accent-primary" />
        Email me about new collections and offers.
      </label>
      <Button type="submit" loading={pending} className="w-full">
        Create account
      </Button>
      <p className="text-center text-sm text-font-light-muted">
        Already have an account?{" "}
        <button type="button" onClick={() => onSwitch("login")} className="font-medium text-font hover:underline">
          Sign in
        </button>
      </p>
    </form>
  );
}

function ForgotForm({ onSwitch }: { onSwitch: (v: AuthView) => void }) {
  const [state, action, pending] = useActionState<{ sentTo?: string; error?: string }, FormData>(async (prev, data) => {
    try {
      const result = await requestPasswordResetAction(prev, data);
      if (isActionError(result)) return { error: result.error };
      return { sentTo: result.sentTo };
    } catch {
      return { error: "Something went wrong. Please try again." };
    }
  }, {});

  if (state.sentTo) {
    return (
      <div className="py-4 text-center">
        <MailCheck className="mx-auto size-10 text-secondary" />
        <p className="mt-4 text-sm">
          If an account exists for <strong>{state.sentTo}</strong>, you&apos;ll get a reset link shortly.
        </p>
        <Button variant="outline" className="mt-6" onClick={() => onSwitch("login")}>
          Back to sign in
        </Button>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <p className="text-sm text-font-light-muted">Enter your email and we&apos;ll send you a link to reset your password.</p>
      {state.error && <ErrorBox>{state.error}</ErrorBox>}
      <Field label="Email" name="email" type="email" autoComplete="email" required data-autofocus />
      <Button type="submit" loading={pending} className="w-full">
        Send reset link
      </Button>
      <button
        type="button"
        onClick={() => onSwitch("login")}
        className="w-full text-center text-sm text-font-light-muted hover:text-font"
      >
        Back to sign in
      </button>
    </form>
  );
}

function AccountView() {
  const { user, setUser, close, accountTarget } = useUI();
  const [pending, setPending] = useState(false);
  // Opened from a link (e.g. a support email): start in that section.
  const [section, setSection] = useState<AccountSection | null>(accountTarget?.section ?? null);
  const [ticketId] = useState(accountTarget?.section === "support" ? accountTarget.ticketId : undefined);
  const [bookingId] = useState(accountTarget?.section === "bookings" ? accountTarget.bookingId : undefined);
  if (!user) return null;
  if (section) {
    return <AccountSectionView section={section} ticketId={ticketId} bookingId={bookingId} onBack={() => setSection(null)} />;
  }
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary text-lg font-semibold text-white uppercase">
          {user.name.slice(0, 1)}
        </span>
        <div>
          <p className="font-medium">{user.name}</p>
          <p className="text-sm text-font-light-muted">{user.email}</p>
        </div>
      </div>
      <nav className="divide-y divide-font-light rounded-xl border border-font-light text-sm">
        {ACCOUNT_SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            className="flex w-full items-center gap-3 px-4 py-3 text-left first:rounded-t-xl last:rounded-b-xl hover:bg-font-light/30"
          >
            <span className="text-font-muted">{s.icon}</span>
            <span className="flex-1">{s.label}</span>
            <span className="text-font-muted">→</span>
          </button>
        ))}
      </nav>
      <Button
        variant="outline"
        className="w-full"
        loading={pending}
        onClick={async () => {
          setPending(true);
          try {
            // Clears the session cookie; an "Unauthorized" result still means signed out.
            await logoutAction();
          } finally {
            setUser(null);
            setPending(false);
            close();
          }
        }}
      >
        <LogOut className="size-4" /> Sign out
      </Button>
    </div>
  );
}

function PasswordField({
  name = "password",
  label = "Password",
  ...props
}: { name?: string; label?: string; autoComplete: string; hint?: string; minLength?: number }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Field label={label} name={name} type={visible ? "text" : "password"} required {...props} className="[&_input]:pr-11" />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute top-[30px] right-1 p-2.5 text-font-muted hover:text-font"
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
      {children}
    </p>
  );
}
