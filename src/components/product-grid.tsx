"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { PackageSearch, RotateCcw } from "lucide-react";
import { useInfiniteProducts } from "@/hooks/use-infinite-products";
import { PRODUCTS_PAGE_SIZE as PAGE_SIZE } from "@/lib/constants";
import type { Category, Product, ProductFilters } from "@/lib/types";
import { ProductCard, ProductCardSkeleton } from "./product-card";
import { Button } from "./ui/form";

/**
 * Pages loaded automatically while scrolling before a "Load more" button
 * appears. Pausing auto-loading is what lets the user reach the footer.
 */
const AUTO_PAGES = 3;

type Props = {
  filters: ProductFilters;
  categories: Category[];
  onQuickView: (product: Product) => void;
  onTotalChange: (total: number | null) => void;
  onReset: () => void;
};

export function ProductGrid({ filters, categories, onQuickView, onTotalChange, onReset }: Props) {
  const { items, total, status, hasMore, loadMore, retry } = useInfiniteProducts(filters);
  const sentinel = useRef<HTMLDivElement>(null);
  const [autoPageLimit, setAutoPageLimit] = useState(AUTO_PAGES);
  const pagesLoaded = Math.ceil(items.length / PAGE_SIZE);
  const autoLoad = hasMore && pagesLoaded < autoPageLimit;

  const reportTotal = useEffectEvent((value: number | null) => onTotalChange(value));
  useEffect(() => {
    reportTotal(status === "loading" ? null : total);
  }, [status, total]);

  // Load the next page when the sentinel comes within 600px of the viewport.
  const onIntersect = useEffectEvent(() => loadMore());
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !autoLoad) return;
    const observer = new IntersectionObserver(
      (entries) => entries[0]?.isIntersecting && onIntersect(),
      { rootMargin: "600px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, status, autoLoad]);

  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name;

  function showMore() {
    setAutoPageLimit(pagesLoaded + AUTO_PAGES);
    loadMore();
  }

  if (status === "loading") {
    return (
      <Grid>
        {Array.from({ length: PAGE_SIZE }, (_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </Grid>
    );
  }

  if (items.length === 0 && status !== "error") {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-font-light px-6 py-20 text-center">
        <PackageSearch className="size-10 text-font-muted" />
        <h3 className="mt-4 font-title text-xl">No products found</h3>
        <p className="mt-2 max-w-sm text-sm text-font-light-muted">
          Try a different search term, widen the price range or clear some filters.
        </p>
        <Button variant="outline" className="mt-6" onClick={onReset}>
          Clear all filters
        </Button>
      </div>
    );
  }

  return (
    <>
      <Grid>
        {items.map((p, i) => (
          <ProductCard
            key={p.id}
            product={p}
            categoryName={p.category ? categoryName(p.category) : undefined}
            onQuickView={onQuickView}
            preload={i < 4}
          />
        ))}
        {status === "loading-more" &&
          Array.from({ length: 4 }, (_, i) => <ProductCardSkeleton key={`s${i}`} />)}
      </Grid>

      <div ref={sentinel} className="h-px" aria-hidden />

      <div className="py-10 text-center text-sm text-font-light-muted" aria-live="polite">
        {status === "error" ? (
          <div className="flex flex-col items-center gap-3">
            <p>Something went wrong loading products.</p>
            <Button variant="outline" onClick={retry}>
              <RotateCcw className="size-4" /> Try again
            </Button>
          </div>
        ) : hasMore && !autoLoad ? (
          <Button variant="outline" onClick={showMore} loading={status === "loading-more"}>
            Load more products
          </Button>
        ) : hasMore ? (
          <span className="sr-only">Loading more products as you scroll</span>
        ) : (
          <p>
            You&apos;ve seen all {total} {total === 1 ? "product" : "products"}.
          </p>
        )}
      </div>
    </>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6">{children}</div>
  );
}
