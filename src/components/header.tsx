"use client";

import { Search, ShoppingBag, User, X } from "lucide-react";
import { useEffect, useEffectEvent } from "react";
import { useCart } from "@/lib/cart-store";
import { formatPrice } from "@/lib/utils";
import { useUI } from "./providers";
import Link from "next/link";

type Props = {
  query: string;
  onQueryChange: (q: string) => void;
  /** Set in Admin → Settings; null = no free delivery. */
  freeShippingThreshold: number | null;
  /** Show the "Services" link (when there are services to book). */
  showServicesLink?: boolean;
};

export function Header({ query, onQueryChange, freeShippingThreshold, showServicesLink }: Props) {
  const { open, user } = useUI();
  const { count } = useCart();

  // ⌘K / Ctrl+K opens the search modal.
  const openSearch = useEffectEvent(() => open("search"));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openSearch();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <div className="bg-dark-background px-4 py-2 text-center text-xs tracking-wide text-font-light">
        {freeShippingThreshold != null && <>Free shipping on orders over {formatPrice(freeShippingThreshold)} · </>}
        30-day returns
      </div>

      <header className="sticky top-0 z-30 border-b border-font-light/70 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:gap-4 sm:px-6 lg:gap-8 lg:px-8">
          <a href="#top" className="shrink-0 font-title text-2xl tracking-tight">
            {/*Terms Gadgets*/}
            <img src="/logo.jpeg" alt="terms-gadgets logo" className="size-12 rounded-full" />
          </a>

          <nav className="hidden items-center gap-6 text-sm md:flex">
            <a href="#shop" className="hover:text-secondary">Shop</a>
            <a href="#collections" className="hover:text-secondary">Collections</a>
            {showServicesLink && <a href="#services" className="hover:text-secondary">Services</a>}
            <Link href="/about" className="hover:text-secondary">About</Link>
          </nav>

          {/* Search field: clicking anywhere on it opens the search modal. It shows the
              query currently applied to the grid, which can be cleared from here. On
              mobile it fills the space between the logo and the account button. */}
          <div role="search" className="relative min-w-0 flex-1 sm:ml-auto sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-font-muted" />
            <button
              type="button"
              onClick={() => open("search")}
              aria-label={query ? `Search products, current search: ${query}` : "Search products"}
              aria-haspopup="dialog"
              className="w-full truncate rounded-full border border-font-light bg-background py-2 pr-10 pl-10 text-left sm:pr-16 text-sm outline-none transition hover:border-primary/40 focus-visible:border-primary"
            >
              {query ? <span className="text-font">{query}</span> : <span className="text-font-muted">Search products</span>}
            </button>
            {query ? (
              <button
                type="button"
                onClick={() => onQueryChange("")}
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-font-muted hover:text-font"
                aria-label="Clear search"
              >
                <X className="size-4" />
              </button>
            ) : (
              <kbd
                aria-hidden
                className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded-md border sm:block border-font-light px-1.5 py-0.5 font-sans text-[11px] text-font-light-muted"
              >
                ⌘K
              </kbd>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">

            {user && user.role === "admin" && (
              <Link
                href="/admin"
                className="hidden md:inline rounded-full bg-font px-4 py-2 text-xs font-medium text-white transition hover:bg-font-muted"
                aria-label="Open search"
              >
                Go to admin
              </Link>
            )}
            <IconButton
              label={user ? `Account: ${user.name}` : "Sign in"}
              onClick={() => open("auth", { authView: "login" })}
            >
              {user ? (
                <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white uppercase">
                  {user.name.slice(0, 1)}
                </span>
              ) : (
                <User className="size-5" />
              )}
            </IconButton>
            <IconButton label={`Cart, ${count} items`} onClick={() => open("cart")}>
              <ShoppingBag className="size-5" />
              {count > 0 && (
                <span className="absolute top-0.5 right-0.5 flex min-w-[18px] items-center justify-center rounded-full bg-secondary px-1 text-[10px] leading-[18px] font-semibold text-white">
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </IconButton>
          </div>
        </div>
      </header>
    </>
  );
}

function IconButton({
  label,
  className = "",
  children,
  onClick,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`relative flex size-10 items-center justify-center rounded-full transition hover:bg-font-light/60 ${className}`}
    >
      {children}
    </button>
  );
}
