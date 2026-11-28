"use client";

import { Check } from "lucide-react";
import type { Category, FilterOption, PriceBounds, ProductFilters } from "@/lib/types";
import { cn, CURRENCY_SYMBOL, formatPrice } from "@/lib/utils";

type Props = {
  filters: ProductFilters;
  categories: Category[];
  collections: FilterOption[];
  /** Slider range, derived from the catalogue's real prices. */
  bounds: PriceBounds;
  onChange: (patch: Partial<ProductFilters>) => void;
  onReset: () => void;
  /** Hide the "Filters" label when a modal already shows it as its title. */
  hideHeading?: boolean;
};

export function FilterPanel({ filters, categories, collections, bounds, onChange, onReset, hideHeading }: Props) {
  const toggle = (key: "categories" | "collections", id: string) => {
    const list: string[] = filters[key];
    onChange({ [key]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] } as Partial<ProductFilters>);
  };

  const activeCount =
    filters.categories.length +
    filters.collections.length +
    (filters.minPrice > bounds.min || filters.maxPrice < bounds.max ? 1 : 0);

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <p className={cn("text-sm font-semibold tracking-wider uppercase", hideHeading && "invisible")}>
          Filters
        </p>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="text-sm text-font-light-muted underline-offset-4 hover:text-font hover:underline"
          >
            Clear all ({activeCount})
          </button>
        )}
      </div>

      <Group title="Category">
        {categories.map((c) => (
          <CheckRow
            key={c.id}
            label={c.name}
            checked={filters.categories.includes(c.id)}
            onChange={() => toggle("categories", c.id)}
          />
        ))}
      </Group>

      <Group title="Collection">
        <div className="flex flex-wrap gap-2">
          {collections.map((c) => {
            const active = filters.collections.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggle("collections", c.id)}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-sm transition",
                  active
                    ? "border-primary bg-primary text-white"
                    : "border-font-light hover:border-primary",
                )}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      </Group>

      <Group title="Price">
        <PriceRange
          bounds={bounds}
          min={filters.minPrice}
          max={filters.maxPrice}
          onChange={(minPrice, maxPrice) => onChange({ minPrice, maxPrice })}
        />
      </Group>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t border-font-light pt-6">
      <legend className="float-left mb-4 w-full font-title text-base">{title}</legend>
      <div className="clear-both space-y-2.5">{children}</div>
    </fieldset>
  );
}

function CheckRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="group flex cursor-pointer items-center gap-3 text-sm">
      <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
      <span className="flex size-[18px] items-center justify-center rounded-[5px] border border-font-muted transition group-hover:border-primary peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-secondary">
        <Check className={cn("size-3 stroke-3 text-white", !checked && "invisible")} />
      </span>
      <span className={checked ? "font-medium" : "text-font"}>{label}</span>
    </label>
  );
}

function PriceRange({
  bounds,
  min,
  max,
  onChange,
}: {
  bounds: PriceBounds;
  min: number;
  max: number;
  onChange: (min: number, max: number) => void;
}) {
  const span = bounds.max - bounds.min;
  const left = ((min - bounds.min) / span) * 100;
  const right = 100 - ((max - bounds.min) / span) * 100;
  const { step } = bounds;

  return (
    <div>
      <div className="relative mx-2 mt-2 mb-6 h-1">
        <div className="absolute inset-0 rounded-full bg-font-light" />
        <div
          className="absolute inset-y-0 rounded-full bg-primary"
          style={{ left: `${left}%`, right: `${right}%` }}
        />
        <input
          type="range"
          aria-label="Minimum price"
          min={bounds.min}
          max={bounds.max}
          step={step}
          value={min}
          onChange={(e) => onChange(Math.min(Number(e.target.value), max - step), max)}
          className="range-thumb"
        />
        <input
          type="range"
          aria-label="Maximum price"
          min={bounds.min}
          max={bounds.max}
          step={step}
          value={max}
          onChange={(e) => onChange(min, Math.max(Number(e.target.value), min + step))}
          className="range-thumb"
        />
      </div>

      <div className="flex items-center gap-3">
        <PriceInput label="Min" bounds={bounds} value={min} onCommit={(v) => onChange(Math.min(v, max - step), max)} />
        <span className="text-font-muted">–</span>
        <PriceInput label="Max" bounds={bounds} value={max} onCommit={(v) => onChange(min, Math.max(v, min + step))} />
      </div>
      <p className="mt-3 text-xs text-font-light-muted">
        {formatPrice(min)} – {formatPrice(max)}
        {max === bounds.max && "+"}
      </p>
    </div>
  );
}

function PriceInput({
  label,
  bounds,
  value,
  onCommit,
}: {
  label: string;
  bounds: PriceBounds;
  value: number;
  onCommit: (v: number) => void;
}) {
  return (
    <label className="flex flex-1 items-center gap-1 rounded-lg border border-font-light px-3 py-2 text-sm focus-within:border-primary">
      <span className="text-font-light-muted">{CURRENCY_SYMBOL}</span>
      <input
        // Remount when the slider moves so the field shows the new value.
        key={value}
        type="number"
        inputMode="numeric"
        aria-label={`${label} price`}
        defaultValue={value}
        min={bounds.min}
        max={bounds.max}
        onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => e.key === "Enter" && commit(e.currentTarget.value)}
        className="w-full bg-transparent outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
    </label>
  );

  function commit(raw: string) {
    const n = Number(raw);
    if (!Number.isNaN(n)) onCommit(Math.max(bounds.min, Math.min(bounds.max, n)));
  }
}
