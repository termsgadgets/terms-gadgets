"use client";

import Image from "next/image";
import { ArrowRight, Loader2, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { searchProductsAction } from "@/app/actions/products";
import { isActionError } from "@/lib/actions";
import type { Product } from "@/lib/types";
import { formatPrice, productImage, productPrice } from "@/lib/utils";
import { useUI } from "../providers";
import { Modal } from "../ui/modal";

const SUGGESTIONS = ["iPhone", "Samsung Galaxy", "MacBook", "Gaming laptop", "AirPods", "Power bank"];

type Props = {
  /** Prefills the search box (e.g. the query currently applied to the grid). */
  initialQuery?: string;
  onSeeAll: (query: string) => void;
  onSelect: (product: Product) => void;
};

export function SearchModal(props: Props) {
  const { modal, close } = useUI();
  return (
    <Modal open={modal === "search"} onClose={close} title="Search" hideTitle variant="top">
      <SearchBody {...props} />
    </Modal>
  );
}

/** Mounted only while the modal is open, so state resets on each open. */
function SearchBody({ initialQuery = "", onSeeAll, onSelect }: Props) {
  const [input, setInput] = useState(initialQuery);
  const query = useDebouncedValue(input.trim(), 250);
  const [result, setResult] = useState<{ query: string; items: Product[] }>({ query: "", items: [] });
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!query) return;
    // Server Actions can't be aborted; drop results for a query the user has moved past.
    let stale = false;
    searchProductsAction(query)
      .then((res) => {
        if (stale) return;
        setResult({ query, items: isActionError(res) ? [] : res });
        setActive(0);
      })
      .catch(() => {
        if (!stale) setResult({ query, items: [] });
      });
    return () => {
      stale = true;
    };
  }, [query]);

  const items = query && result.query === query ? result.items : [];
  const loading = !!input.trim() && result.query !== input.trim();

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (items[active]) onSelect(items[active]);
          else if (input.trim()) onSeeAll(input.trim());
        }}
        className="flex items-center gap-3 border-b border-font-light px-5"
      >
        {loading ? (
          <Loader2 className="size-5 shrink-0 animate-spin text-font-muted" />
        ) : (
          <Search className="size-5 shrink-0 text-font-muted" />
        )}
        <input
          data-autofocus
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => Math.min(i + 1, items.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.max(i - 1, 0));
            }
          }}
          placeholder="Search phones, laptops, accessories…"
          aria-label="Search products"
          className="h-16 flex-1 bg-transparent text-base outline-none placeholder:text-font-muted [&::-webkit-search-cancel-button]:hidden"
        />
        <kbd className="hidden rounded-md border border-font-light px-1.5 py-0.5 text-[11px] text-font-light-muted sm:block">
          ESC
        </kbd>
      </form>

      <div className="max-h-[60dvh] overflow-y-auto p-3">
        {!input.trim() ? (
          <div className="p-3">
            <p className="mb-3 text-xs tracking-wider text-font-light-muted uppercase">Popular searches</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setInput(s)}
                  className="rounded-full border border-font-light px-3.5 py-1.5 text-sm hover:border-primary"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : !loading && items.length === 0 ? (
          <p className="p-6 text-center text-sm text-font-light-muted">
            No results for “{input.trim()}”.
          </p>
        ) : (
          <ul role="listbox" aria-label="Search results">
            {items.map((p, i) => (
              <li key={p.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => onSelect(p)}
                  className={`flex w-full items-center gap-4 rounded-xl p-2.5 text-left transition ${i === active ? "bg-font-light/50" : ""}`}
                >
                  <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-font-light">
                    <Image src={productImage(p)} alt="" fill sizes="56px" className="object-cover" />
                  </div>
                  <span className="flex-1 text-sm font-medium">{p.title}</span>
                  <span className="text-sm">{formatPrice(productPrice(p))}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {input.trim() && items.length > 0 && (
          <button
            type="button"
            onClick={() => onSeeAll(input.trim())}
            className="mt-2 flex w-full items-center justify-between rounded-xl border-t border-font-light px-3 py-3.5 text-sm font-medium hover:text-secondary"
          >
            See all results for “{input.trim()}” <ArrowRight className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}
