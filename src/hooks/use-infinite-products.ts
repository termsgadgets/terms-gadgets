import { useEffect, useRef, useState } from "react";
import { getProductsAction } from "@/app/actions/products";
import { isActionError } from "@/lib/actions";
import type { Product, ProductFilters } from "@/lib/types";

type Status = "loading" | "idle" | "loading-more" | "error";

type State = {
  items: Product[];
  nextCursor: string | null;
  total: number;
  status: Status;
};

/**
 * Cursor-based infinite list. The consuming component is keyed by the
 * filters, so a filter change remounts it and starts again from page one.
 *
 * Server Actions can't be aborted, so responses that arrive after the
 * component unmounts (i.e. after the filters changed) are ignored instead.
 */
export function useInfiniteProducts(filters: ProductFilters) {
  const [state, setState] = useState<State>({
    items: [],
    nextCursor: null,
    total: 0,
    status: "loading",
  });
  const busy = useRef(false);
  const mounted = useRef(true);

  function fetchPage(cursor: string | null) {
    busy.current = true;
    return getProductsAction(filters, cursor)
      .then((page) => {
        if (!mounted.current) return;
        if (isActionError(page)) throw new Error(page.error);
        setState((s) => ({
          items: cursor ? [...s.items, ...page.items] : page.items,
          nextCursor: page.nextCursor,
          total: page.total,
          status: "idle",
        }));
      })
      .catch((err) => {
        if (!mounted.current) return;
        console.error(err);
        setState((s) => ({ ...s, status: "error" }));
      })
      .finally(() => {
        busy.current = false;
      });
  }

  // First page (re-runs only on remount, i.e. when filters change).
  useEffect(() => {
    mounted.current = true;
    fetchPage(null);
    return () => {
      mounted.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  function loadMore() {
    if (busy.current || !state.nextCursor || state.status === "error") return;
    setState((s) => ({ ...s, status: "loading-more" }));
    fetchPage(state.nextCursor);
  }

  function retry() {
    if (busy.current) return;
    const firstPage = state.items.length === 0;
    setState((s) => ({ ...s, status: firstPage ? "loading" : "loading-more" }));
    fetchPage(firstPage ? null : state.nextCursor);
  }

  return { ...state, hasMore: state.nextCursor !== null, loadMore, retry };
}
