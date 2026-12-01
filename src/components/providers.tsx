"use client";

import { createContext, use, useEffect, useState, type ReactNode } from "react";
import type { User } from "@/lib/types";
import { wishlist } from "@/lib/wishlist-store";

export type ModalName = "auth" | "cart" | "checkout" | "search" | "filters";
export type AuthView = "login" | "register" | "forgot";

/** A place inside the account modal to open, e.g. a support conversation. */
export type AccountTarget = { section: "support"; ticketId?: string };

type OpenOptions = {
  authView?: AuthView;
  /** When opening "auth": the modal to continue to once the user has signed in. */
  then?: ModalName;
  /** When opening "auth" for a signed-in user: jump to this part of their account. */
  account?: AccountTarget;
};

type UIContextValue = {
  modal: ModalName | null;
  authView: AuthView;
  setAuthView: (view: AuthView) => void;
  open: (modal: ModalName, opts?: OpenOptions) => void;
  close: () => void;
  user: User | null;
  setUser: (user: User | null) => void;
  /** Call after a successful sign-in/registration: stores the user and resumes any pending modal. */
  completeAuth: (user: User) => void;
  /** Where the account modal should open (cleared when the modal closes). */
  accountTarget: AccountTarget | null;
};

const UIContext = createContext<UIContextValue | null>(null);

export function Providers({ children }: { children: ReactNode }) {
  const [modal, setModal] = useState<ModalName | null>(null);
  const [authView, setAuthView] = useState<AuthView>("login");
  // Seeded from the session cookie by <SessionSync /> (rendered in the root layout).
  const [user, setUser] = useState<User | null>(null);
  const [afterAuth, setAfterAuth] = useState<ModalName | null>(null);
  const [accountTarget, setAccountTarget] = useState<AccountTarget | null>(null);

  // Saved products follow the signed-in user.
  const userId = user?.id;
  useEffect(() => {
    if (userId) wishlist.load();
    else wishlist.clear();
  }, [userId]);

  // Links from support emails (/?support=<ticket id>) open that conversation in
  // the account modal; signed-out customers sign in first and continue there.
  useEffect(() => {
    const timer = setTimeout(() => {
      const url = new URL(window.location.href);
      const ticketId = url.searchParams.get("support");
      if (ticketId === null) return;
      url.searchParams.delete("support");
      window.history.replaceState(window.history.state, "", url);
      setAccountTarget({ section: "support", ticketId: ticketId || undefined });
      setAfterAuth("auth");
      setModal("auth");
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const value: UIContextValue = {
    modal,
    authView,
    setAuthView,
    open: (name, opts) => {
      if (opts?.authView) setAuthView(opts.authView);
      setAfterAuth(name === "auth" ? (opts?.then ?? null) : null);
      setAccountTarget(name === "auth" ? (opts?.account ?? null) : null);
      setModal(name);
    },
    close: () => {
      setAfterAuth(null);
      setAccountTarget(null);
      setModal(null);
    },
    user,
    setUser,
    completeAuth: (signedIn) => {
      setUser(signedIn);
      setModal(afterAuth);
      setAfterAuth(null);
    },
    accountTarget,
  };

  return <UIContext value={value}>{children}</UIContext>;
}

export function useUI() {
  const ctx = use(UIContext);
  if (!ctx) throw new Error("useUI must be used inside <Providers>");
  return ctx;
}

/**
 * Copies the server-side session user into the UI context. Rendered behind a
 * <Suspense> boundary in the root layout so the session read doesn't block the
 * static shell. Re-renders (and re-syncs) whenever an action sets or clears the
 * session cookie.
 */
export function SessionSync({ user }: { user: User | null }) {
  const { setUser } = useUI();
  useEffect(() => {
    setUser(user);
  }, [user, setUser]);
  return null;
}
