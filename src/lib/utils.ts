import { CUSTOMER_PRICE_MARKUP } from "./constants";
import type { PriceBounds, Product } from "./types";

// Naira, e.g. ₦180,000 — kobo only shown when present (₦13,500.75).
const currency = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  trailingZeroDisplay: "stripIfInteger",
});

export const CURRENCY_SYMBOL = "₦";

export const formatPrice = (value: number) => currency.format(value);

/** Tiny className joiner — avoids adding a dependency for this. */
export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

const relativeTime = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "just now", "5 minutes ago", "yesterday", "3 days ago"… */
export function timeAgo(date: string | Date) {
  const seconds = Math.round((new Date(date).getTime() - Date.now()) / 1000);
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of steps) {
    if (Math.abs(seconds) >= size) return relativeTime.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

export function greeting() {
  const today = new Date();
  const hour = today.getHours();
  if (hour >= 16) return 'Good evening';
  if (hour >= 12 && hour < 16) return 'Good afternoon';

  return 'Good morning';
}

/* ───────────────────────────── Delivery ───────────────────────────── */

const businessDays = (n: number) => `${n} business day${n === 1 ? "" : "s"}`;

/** Standard delivery is free once the subtotal reaches the threshold (null = never free). */
export function isFreeDelivery(methodId: string, subtotal: number, threshold: number | null) {
  return threshold != null && methodId === "standard" && subtotal >= threshold;
}

/** Delivery window text from a range of business days (0 = same day), e.g. "4–6 business days". */
export function formatDeliveryEta(minDays: number, maxDays: number) {
  if (maxDays <= 0) return "Same day";
  if (minDays <= 0) return `Same day to ${businessDays(maxDays)}`;
  if (minDays === maxDays) return businessDays(minDays);
  return `${minDays}–${maxDays} business days`;
}

/* ───────────────────────────── Product helpers ───────────────────────────── */

/** Shown when a product has no variant images yet. */
export const PRODUCT_IMAGE_FALLBACK = "/logo.jpeg";

/** Products this many days old or less get the "New" badge (2 weeks). */
const NEW_PRODUCT_DAYS = 14;

export function getVariant(product: Product, variantId?: string) {
  return variantId ? product.variants.find((v) => v.id === variantId) : undefined;
}

/**
 * Image for a product: the chosen variant's photo, else the cover (first gallery
 * image), else the first variant's photo, else a placeholder.
 * (`images` can be missing on products saved in old cart snapshots.)
 */
export function productImage(product: Product, variantId?: string) {
  return (
    getVariant(product, variantId)?.mediaUrl ??
    product.images?.[0] ??
    product.variants[0]?.mediaUrl ??
    PRODUCT_IMAGE_FALLBACK
  );
}

/** Every photo of a product for the storefront gallery: gallery images first, then option photos, without duplicates. */
export function productGallery(product: Product) {
  return [...new Set([...(product.images ?? []), ...product.variants.map((v) => v.mediaUrl)].filter(Boolean))];
}

/* ───────────────────────────── Pricing ───────────────────────────── */

/** Storefront prices are rounded to the nearest ₦50 (they end in 50 or 00), to suit naira notes. */
export const PRICE_ROUNDING = 50;

/**
 * What shoppers see and pay for an admin price: the price plus half the VAT,
 * rounded to the nearest ₦50 (₦100,000 → ₦103,750; ₦99,980 → ₦103,750;
 * halves round up). Used by the storefront and by the server when pricing
 * orders, so the two always agree.
 */
export function customerPrice(adminPrice: number) {
  return Math.round((adminPrice * (1 + CUSTOMER_PRICE_MARKUP)) / PRICE_ROUNDING) * PRICE_ROUNDING;
}

/**
 * The admin-price range whose storefront prices fall within [min, max], for
 * database queries (the database stores admin prices). Inverse of
 * `customerPrice`: use as `{ $gte: from, $lt: below }`.
 */
export function adminPriceRange(min: number, max: number) {
  const factor = 1 + CUSTOMER_PRICE_MARKUP;
  // Storefront prices are k × 50 for whole k; Math.round(x) = k exactly when x ∈ [k − 0.5, k + 0.5).
  const lowest = Math.ceil(min / PRICE_ROUNDING);
  const highest = Math.floor(max / PRICE_ROUNDING);
  return {
    from: ((lowest - 0.5) * PRICE_ROUNDING) / factor,
    below: ((highest + 0.5) * PRICE_ROUNDING) / factor,
  };
}

/** The admin's price for a product, using the variant's override when it has one. */
export function productBasePrice(product: Product, variantId?: string) {
  return getVariant(product, variantId)?.price ?? product.price;
}

/** Storefront price for a product (or one of its variants): see `customerPrice`. */
export function productPrice(product: Product, variantId?: string) {
  return customerPrice(productBasePrice(product, variantId));
}

/**
 * VAT that was added on top of older orders (placed before prices included it).
 * 0 for current orders, whose total is just items + delivery.
 */
export function addedVat(order: { total: number; subtotal: number; shippingFee: number }) {
  return Math.max(0, Math.round((order.total - order.subtotal - order.shippingFee) * 100) / 100);
}

/** "New" badge: added 2 weeks ago or less. */
export function isNewProduct(product: Product) {
  const created = new Date(product.createdAt).getTime();
  return Date.now() - created <= NEW_PRODUCT_DAYS * 24 * 60 * 60 * 1000;
}

/**
 * Turns the catalogue's min/max price into slider bounds with a sensible step
 * (roughly 20–200 stops whatever the currency's magnitude).
 */
export function toPriceBounds(range: { min: number; max: number }): PriceBounds {
  const span = Math.max(range.max - range.min, 0);
  const step = span > 0 ? Math.max(1, 10 ** Math.floor(Math.log10(span / 20))) : 1;
  const min = Math.floor(range.min / step) * step;
  let max = Math.ceil(range.max / step) * step;
  // Empty catalogue or a single price: keep the slider usable.
  if (max <= min) max = min + step * 10;
  return { min, max, step };
}

/* ───────────────────────────── Services ───────────────────────────── */

/** "₦15,000", or "From ₦15,000" when the final price depends on the job. */
export const formatServicePrice = (s: { price: number; priceFrom: boolean }) =>
  `${s.priceFrom ? "From " : ""}${formatPrice(s.price)}`;
