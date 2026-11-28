import type { Category, DeliveryOption, OrderStatus, ShippingMethodId } from "./types";

// All amounts are in Naira (₦).
/** Free standard delivery from this subtotal, until an admin changes it in Admin → Settings. */
export const DEFAULT_FREE_SHIPPING_THRESHOLD = 500_000;

/** Nigerian VAT (7.5%). Used by the server when pricing an order. */
export const TAX_RATE = 0.075;

export const SHIPPING_METHOD_IDS = ["standard", "express"] as const;

export const SHIPPING_METHOD_NAMES: Record<ShippingMethodId, string> = {
  standard: "Standard",
  express: "Express",
};

/**
 * Delivery prices and timelines used until an admin saves their own in
 * Admin → Settings (stored in the StoreSettings collection).
 */
export const DEFAULT_DELIVERY_OPTIONS: DeliveryOption[] = [
  { id: "standard", name: "Standard", minDays: 4, maxDays: 6, eta: "4–6 business days", price: 5_000 },
  { id: "express", name: "Express", minDays: 1, maxDays: 2, eta: "1–2 business days", price: 12_000 },
];

/** Longest delivery window an admin can pick, in business days. */
export const MAX_DELIVERY_DAYS = 30;

/** Single source of truth for product categories (also used by the Product schema enum). */
export const PRODUCT_CATEGORIES = [
  { id: "phones", name: "Mobile Phones" },
  { id: "laptops", name: "Laptops" },
  { id: "desktops", name: "Desktops & PCs" },
  { id: "accessories", name: "Accessories" },
] as const satisfies readonly Category[];

export const PRODUCT_CATEGORY_IDS = PRODUCT_CATEGORIES.map((c) => c.id);

export const PRODUCT_STATUSES = ["active", "inactive", "draft"] as const;

/** Storefront page size for the product grid. */
export const PRODUCTS_PAGE_SIZE = 12;

/** How long a password-reset link stays valid. */
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

/** Admin tables: rows per page. */
export const ADMIN_PAGE_SIZE = 10;

/**
 * Order lifecycle. Each status lists the statuses an admin can move it to.
 * Stock is taken when an order becomes "paid" and returned if a paid order is cancelled.
 */
export const ORDER_STATUS_FLOW = {
  pending: ["paid", "cancelled"],
  paid: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
} as const satisfies Record<OrderStatus, readonly OrderStatus[]>;

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Pending",
  paid: "Paid",
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};
