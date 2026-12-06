"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import type {
  Category,
  FilterOption,
  FilterOptions,
  PriceBounds,
  Product,
  ProductFilters,
  Service,
  SortOption,
  StoreSettings,
} from "@/lib/types";
import { formatPrice, toPriceBounds } from "@/lib/utils";
import { FilterPanel } from "./filter-panel";
import { Footer } from "./footer";
import { Header } from "./header";
import { Hero } from "./hero";
import { AuthModal } from "./modals/auth-modal";
import { BookingModal } from "./modals/booking-modal";
import { CartModal } from "./modals/cart-modal";
import { CheckoutModal } from "./modals/checkout-modal";
import { QuickViewModal } from "./modals/quick-view-modal";
import { SearchModal } from "./modals/search-modal";
import { ProductGrid } from "./product-grid";
import { useUI } from "./providers";
import { ServicesSection } from "./services-section";
import { Modal } from "./ui/modal";

const defaultFilters = (bounds: PriceBounds): ProductFilters => ({
  query: "",
  categories: [],
  collections: [],
  minPrice: bounds.min,
  maxPrice: bounds.max,
  sort: "featured",
});

const SORT_LABELS: Record<SortOption, string> = {
  featured: "Featured",
  newest: "Newest",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
};

type Props = {
  categories: Category[];
  collections: FilterOption[];
  priceRange: FilterOptions["priceRange"];
  /** Delivery prices/timelines set by the admin. */
  settings: StoreSettings;
  /** Bookable services (Admin → Services); the section is hidden when there are none. */
  services: Service[];
};

export function Shop({ categories, collections, priceRange, settings, services }: Props) {
  const ui = useUI();
  // Slider bounds come from the catalogue's real min/max price.
  const bounds = useMemo(() => toPriceBounds(priceRange), [priceRange]);
  const DEFAULT_FILTERS = useMemo(() => defaultFilters(bounds), [bounds]);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [total, setTotal] = useState<number | null>(null);
  const [quickView, setQuickView] = useState<Product | null>(null);

  const update = (patch: Partial<ProductFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const reset = () => setFilters((f) => ({ ...DEFAULT_FILTERS, sort: f.sort }));
  const toggleCollection = (id: string) =>
    update({
      collections: filters.collections.includes(id)
        ? filters.collections.filter((c) => c !== id)
        : [...filters.collections, id],
    });

  // Typing and dragging the price slider are debounced; clicks apply instantly.
  const query = useDebouncedValue(filters.query, 300);
  const price = useDebouncedValue(`${filters.minPrice}-${filters.maxPrice}`, 300);
  const applied = useMemo<ProductFilters>(() => {
    const [minPrice, maxPrice] = price.split("-").map(Number);
    return {
      query,
      // A handle resting at the end of the slider means "no limit" (the UI shows "+"),
      // so products added after the bounds were cached are never filtered out.
      minPrice: minPrice <= bounds.min ? 0 : minPrice,
      maxPrice: maxPrice >= bounds.max ? Number.MAX_SAFE_INTEGER : maxPrice,
      categories: filters.categories,
      collections: filters.collections,
      sort: filters.sort,
    };
  }, [query, price, bounds, filters.categories, filters.collections, filters.sort]);

  const pills = [
    ...(filters.query ? [{ key: "q", label: `“${filters.query}”`, clear: () => update({ query: "" }) }] : []),
    ...filters.categories.map((id) => ({
      key: `c-${id}`,
      label: categories.find((c) => c.id === id)?.name ?? id,
      clear: () => update({ categories: filters.categories.filter((x) => x !== id) }),
    })),
    ...filters.collections.map((id) => ({
      key: `k-${id}`,
      label: collections.find((c) => c.id === id)?.name ?? id,
      clear: () => update({ collections: filters.collections.filter((x) => x !== id) }),
    })),
    ...(filters.minPrice > bounds.min || filters.maxPrice < bounds.max
      ? [
          {
            key: "price",
            label: `${formatPrice(filters.minPrice)} – ${formatPrice(filters.maxPrice)}`,
            clear: () => update({ minPrice: bounds.min, maxPrice: bounds.max }),
          },
        ]
      : []),
  ];

  const filterPanel = (hideHeading?: boolean) => (
    <FilterPanel
      hideHeading={hideHeading}
      filters={filters}
      categories={categories}
      collections={collections}
      bounds={bounds}
      onChange={update}
      onReset={reset}
    />
  );

  return (
    <>
      <Header
        query={filters.query}
        onQueryChange={(q) => update({ query: q })}
        freeShippingThreshold={settings.freeShippingThreshold}
        showServicesLink={services.length > 0}
      />

      <main className="flex-1">
        <Hero
          collections={collections}
          activeCollections={filters.collections}
          onToggleCollection={toggleCollection}
        />

        {services.length > 0 && <ServicesSection services={services} />}

        <section id="shop" className="mx-auto max-w-7xl scroll-mt-16 px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-font-light pb-6">
            <div>
              <h2 className="font-title text-3xl">All products</h2>
              <p className="mt-1 text-sm text-font-light-muted" aria-live="polite">
                {total === null ? "Loading…" : `${total} ${total === 1 ? "item" : "items"}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => ui.open("filters")}
                className="flex items-center gap-2 rounded-full border border-font-light px-4 py-2 text-sm lg:hidden"
              >
                <SlidersHorizontal className="size-4" /> Filters
                {pills.length > 0 && (
                  <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[11px] text-white">
                    {pills.length}
                  </span>
                )}
              </button>
              <label className="flex items-center gap-2 rounded-full border border-font-light px-4 py-2 text-sm">
                <span className="hidden text-font-light-muted sm:inline">Sort</span>
                <select
                  value={filters.sort}
                  onChange={(e) => update({ sort: e.target.value as SortOption })}
                  className="cursor-pointer bg-transparent font-medium outline-none"
                >
                  {Object.entries(SORT_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {pills.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {pills.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={p.clear}
                  className="flex items-center gap-1.5 rounded-full bg-font-light/60 py-1.5 pr-2.5 pl-3.5 text-sm transition hover:bg-font-light"
                >
                  {p.label} <X className="size-3.5" aria-label="Remove filter" />
                </button>
              ))}
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_FILTERS)}
                className="px-2 text-sm text-font-light-muted underline underline-offset-4 hover:text-font"
              >
                Clear all
              </button>
            </div>
          )}

          <div className="mt-8 grid gap-4 lg:grid-cols-[280px_1fr]">
            <aside className="hidden lg:block">
              <div className="sticky top-24 max-h-[calc(100dvh-2.5rem)] overflow-y-auto overscroll-contain pr-2">
                {filterPanel()}
              </div>
            </aside>
            <ProductGrid
              key={JSON.stringify(applied)}
              filters={applied}
              categories={categories}
              onQuickView={setQuickView}
              onTotalChange={setTotal}
              onReset={() => setFilters(DEFAULT_FILTERS)}
            />
          </div>
        </section>
      </main>

      <Footer />

      {/* ───── Modals ───── */}
      <Modal open={ui.modal === "filters"} onClose={ui.close} title="Filters" variant="left">
        <div className="p-6">{filterPanel(true)}</div>
        <div className="sticky bottom-0 border-t border-font-light bg-background p-4">
          <button
            type="button"
            onClick={ui.close}
            className="w-full rounded-full bg-primary py-3 text-sm font-medium text-white"
          >
            Show {total ?? ""} results
          </button>
        </div>
      </Modal>
      <SearchModal
        initialQuery={filters.query}
        onSeeAll={(q) => {
          update({ query: q });
          ui.close();
          document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
        }}
        onSelect={(p) => {
          ui.close();
          setQuickView(p);
        }}
      />
      <QuickViewModal
        product={quickView}
        category={categories.find((c) => c.id === quickView?.category)?.name}
        onClose={() => setQuickView(null)}
        freeShippingThreshold={settings.freeShippingThreshold}
      />
      <CartModal freeShippingThreshold={settings.freeShippingThreshold} />
      <CheckoutModal settings={settings} />
      <BookingModal settings={settings} />
      <AuthModal />
    </>
  );
}
