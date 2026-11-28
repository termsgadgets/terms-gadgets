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

const NEW_PRODUCT_DAYS = 30;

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

/** Price for a product, using the variant's override when it has one. */
export function productPrice(product: Product, variantId?: string) {
  return getVariant(product, variantId)?.price ?? product.price;
}

/** "New" badge: added within the last 30 days. */
export function isNewProduct(product: Product) {
  const created = new Date(product.createdAt).getTime();
  return Date.now() - created < NEW_PRODUCT_DAYS * 24 * 60 * 60 * 1000;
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
