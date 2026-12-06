import type {
  AdminNotificationType,
  BookingStatus,
  Category,
  DeliveryOption,
  OrderStatus,
  ServiceMode,
  ServiceStatus,
  ShippingMethodId,
  SupportTicketStatus,
  SupportTopic,
} from "./types";

// All amounts are in Naira (₦).
/** Free standard delivery from this subtotal, until an admin changes it in Admin → Settings. */
export const DEFAULT_FREE_SHIPPING_THRESHOLD = 500_000;

/** Nigerian VAT (7.5%). */
export const TAX_RATE = 0.075;

/**
 * Shoppers see (and pay) the admin's price plus half the VAT, already included,
 * rounded to the nearest ₦50, so no VAT is added at checkout: ₦100,000 → ₦103,750.
 * See `customerPrice()`.
 */
export const CUSTOMER_PRICE_MARKUP = TAX_RATE / 2;

export const SHIPPING_METHOD_IDS = ["standard", "express"] as const;

export const SHIPPING_METHOD_NAMES: Record<ShippingMethodId, string> = {
  standard: "Standard",
  express: "Express",
};

/** Shown on orders the customer collects from the shop (always free). */
export const PICKUP_METHOD_NAME = "Store pickup";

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

/* ─────────────────────────────── Support ─────────────────────────────── */

export const SUPPORT_TOPICS: { id: SupportTopic; label: string }[] = [
  { id: "order", label: "An order" },
  { id: "payment", label: "Payment / bank transfer" },
  { id: "delivery", label: "Delivery" },
  { id: "product", label: "A product" },
  { id: "account", label: "My account" },
  { id: "other", label: "Something else" },
];
export const SUPPORT_TOPIC_IDS = SUPPORT_TOPICS.map((t) => t.id) as [SupportTopic, ...SupportTopic[]];

export const SUPPORT_STATUSES = ["open", "answered", "closed"] as const satisfies readonly SupportTicketStatus[];

/** Shopper-facing wording; the admin dashboard uses its own (see admin support page). */
export const SUPPORT_STATUS_LABELS: Record<SupportTicketStatus, string> = {
  open: "Awaiting reply",
  answered: "Replied",
  closed: "Closed",
};

/** Abuse limits for the support system. */
export const SUPPORT_LIMITS = {
  /** Open or answered tickets a customer can have at once. */
  activeTicketsPerCustomer: 10,
  messagesPerTicket: 200,
  messageLength: 5_000,
  subjectLength: 120,
};

/** Everything the admin bell can show (also the AdminNotification schema enum). */
export const ADMIN_NOTIFICATION_TYPES = [
  "order_placed",
  "low_stock",
  "out_of_stock",
  "support_ticket",
  "support_message",
  "booking_request",
  "booking_update",
] as const satisfies readonly AdminNotificationType[];

/* ─────────────────────────────── Services ─────────────────────────────── */

export const SERVICE_MODES = ["home", "office"] as const satisfies readonly ServiceMode[];
export const SERVICE_STATUSES = ["active", "hidden"] as const satisfies readonly ServiceStatus[];

export const SERVICE_MODE_LABELS: Record<ServiceMode, string> = {
  home: "Home service",
  office: "At our office",
};

/** Bookable start times (Lagos time). Customers pick one; admins can propose any of these when rescheduling. */
export const BOOKING_TIME_SLOTS = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"];

/** How far ahead customers can book, in days. */
export const BOOKING_WINDOW_DAYS = 90;

/** Same-day bookings need at least this much notice. */
export const BOOKING_LEAD_MINUTES = 60;

/** Open bookings (not finished, declined or cancelled) a customer can have at once. */
export const MAX_ACTIVE_BOOKINGS = 5;

export const BOOKING_STATUSES = [
  "requested",
  "rescheduled",
  "confirmed",
  "paid",
  "completed",
  "declined",
  "cancelled",
] as const satisfies readonly BookingStatus[];

/** Still waiting on someone and not paid: these are cancelled automatically once overdue. */
export const UNPAID_ACTIVE_BOOKING_STATUSES = ["requested", "rescheduled", "confirmed"] as const satisfies readonly BookingStatus[];

/** Admin dashboard wording. */
export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  requested: "New request",
  rescheduled: "New date proposed",
  confirmed: "Awaiting payment",
  paid: "Paid",
  completed: "Completed",
  declined: "Declined",
  cancelled: "Cancelled",
};

/** Customer wording. */
export const BOOKING_STATUS_LABELS_CUSTOMER: Record<BookingStatus, string> = {
  requested: "Awaiting confirmation",
  rescheduled: "New date proposed",
  confirmed: "Confirmed · awaiting payment",
  paid: "Paid",
  completed: "Completed",
  declined: "Declined",
  cancelled: "Cancelled",
};

/* ─────────────────────────────── Business ─────────────────────────────── */

/** Registration details shown on the About page and in the footer (public CAC record). */
export const BUSINESS_INFO = {
  registeredName: "TERMS GADGETS AND SERVICES",
  /** e.g. "BN 1234567" or "RC 1234567". null hides it until the number is available. */
  registrationNumber: "9955604" as string | null,
  registeredAddress: "14, Nevis Street, Mission Road, Benin City, Edo State, Nigeria",
  registeredWith: "Registered with the Corporate Affairs Commission (CAC), Nigeria",
};
