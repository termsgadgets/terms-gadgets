import type { HTMLInputTypeAttribute } from "react";
import type { Types } from "mongoose";

type TimeStamp = Date | string;

/* ───────────────────────────── Catalogue ───────────────────────────── */

export type ProductCategory = "phones" | "laptops" | "accessories" | "desktops";
export type ProductStatus = "active" | "inactive" | "draft";

export type ProductVariant = {
  id: string;
  label: string;
  mediaUrl: string;
  /** Overrides the product price when set. */
  price?: number;
};

export type ProductCollectionRef = {
  label: string;
  slug: string;
};

export type Product = {
  id: string;
  title: string;
  description: string;
  /** 0 only on drafts saved without a price. */
  price: number;
  /** Gallery photos, independent of options. The first one is the cover. */
  images: string[];
  /** Each option has exactly one photo of its own. */
  variants: ProductVariant[];
  /** null only on drafts saved without a category. */
  category: ProductCategory | null;
  /** 0 on drafts saved without a stock count. */
  inventory: number;
  collections: ProductCollectionRef[];
  status: ProductStatus;
  createdAt: TimeStamp;
  updatedAt: TimeStamp;
};

export type Collection = {
  id: string;
  label: string;
  slug: string;
  mediaUrl?: string;
  createdAt: TimeStamp;
  updatedAt: TimeStamp;
};

export type Category = { id: ProductCategory; name: string };

/** A single selectable value in the storefront filter sidebar. */
export type FilterOption = { id: string; name: string };

export type FilterOptions = {
  categories: Category[];
  /** `id` is the collection slug — pass it back in `ProductFilters.collections`. */
  collections: FilterOption[];
  /** Lowest/highest price among active products. */
  priceRange: { min: number; max: number };
};

/** Price slider range derived from `FilterOptions.priceRange`. */
export type PriceBounds = { min: number; max: number; step: number };

export type SortOption = "featured" | "newest" | "price-asc" | "price-desc";

export type ProductFilters = {
  query: string;
  categories: ProductCategory[];
  /** Collection slugs. */
  collections: string[];
  minPrice: number;
  maxPrice: number;
  sort: SortOption;
};

/** Cursor-paginated response. */
export type ProductPage = {
  items: Product[];
  nextCursor: string | null;
  total: number;
};

/* ─────────────────────────────── Cart ──────────────────────────────── */

export type CartItem = {
  /** Unique per product + variant, e.g. "<productId>:<variantId>". */
  lineId: string;
  /** Snapshot for display only — the server re-prices every order. */
  product: Product;
  quantity: number;
  variantId?: string;
  variantLabel?: string;
};

/* ────────────────────────────── Orders ─────────────────────────────── */

export type ShippingMethodId = "standard" | "express";

/** A delivery method as set by the admin (Admin → Settings). */
export type DeliveryOption = {
  id: ShippingMethodId;
  name: string;
  /** Delivery window in business days (0 = same day). */
  minDays: number;
  maxDays: number;
  /** Shown to shoppers, generated from minDays/maxDays, e.g. "4–6 business days". */
  eta: string;
  price: number;
};

/** The account customers pay into by bank transfer (set by the admin). */
export type BankDetails = {
  bankName: string;
  accountNumber: string;
  accountName: string;
};

/** How the customer gets their order: delivered to them, or collected from the shop. */
export type FulfillmentType = "delivery" | "pickup";

/** Where customers collect pickup orders, and how to reach the shop (set by the admin). */
export type PickupLocation = {
  address: string;
  phone: string;
  email?: string;
  /** Free text, e.g. "Mon–Sat, 9am–6pm". */
  hours?: string;
};

/** Store settings that the storefront needs (all safe to show publicly). */
export type StoreSettings = {
  delivery: DeliveryOption[];
  /** Standard delivery is free from this subtotal (₦). null = free delivery is turned off. */
  freeShippingThreshold: number | null;
  /** null until an admin adds the account in Admin → Settings. */
  bank: BankDetails | null;
  /** null until an admin adds a pickup address; store pickup isn't offered without one. */
  pickup: PickupLocation | null;
  /** Days customers can't book services, as "YYYY-MM-DD" (Lagos time). May include past days. */
  blockedDates: string[];
};
export type OrderStatus = "pending" | "paid" | "processing" | "shipped" | "delivered" | "cancelled";
export type PaymentStatus = "unpaid" | "paid" | "failed" | "refunded";

export type ShippingAddress = {
  /** Full name. */
  name: string;
  address: string;
  city: string;
  /** State, e.g. Lagos. */
  region: string;
  phone: string;
};

/** Orders placed before the checkout was simplified stored the address in this older shape. */
export type LegacyShippingAddress = {
  firstName?: string;
  lastName?: string;
  address1?: string;
  address2?: string;
  postalCode?: string;
  country?: string;
};

export type OrderItem = {
  productId: string;
  variantId?: string;
  title: string;
  variantLabel?: string;
  mediaUrl?: string;
  unitPrice: number;
  quantity: number;
};

export type Order = {
  id: string;
  orderNumber: string;
  userId?: string;
  email: string;
  items: OrderItem[];
  fulfillment: FulfillmentType;
  /** For pickup orders only the name and phone are filled in. */
  shippingAddress: ShippingAddress;
  shippingMethod: { id: ShippingMethodId | "pickup"; name: string; price: number };
  /** Pickup orders: the shop's details as they were when the order was placed. */
  pickupLocation?: PickupLocation;
  subtotal: number;
  shippingFee: number;
  tax: number;
  total: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  createdAt: TimeStamp;
  updatedAt: TimeStamp;
};

/* ───────────────────────────── Services ───────────────────────────── */

/** Where a service is carried out: at the customer's place, or at our office (the store pickup address). */
export type ServiceMode = "home" | "office";
export type ServiceStatus = "active" | "hidden";

export type Service = {
  id: string;
  title: string;
  description: string;
  /** In naira, shown as is (no VAT markup). With `priceFrom`, the final price is set when a booking is accepted. */
  price: number;
  /** Shown as "From ₦X": the real cost depends on the job. */
  priceFrom: boolean;
  /** Free text, e.g. "About 1 hour". */
  duration?: string;
  mediaUrl?: string;
  /** Where customers can choose to have it done (at least one). */
  modes: ServiceMode[];
  status: ServiceStatus;
  createdAt: TimeStamp;
  updatedAt: TimeStamp;
};

/**
 * requested → the admin accepts (confirmed), proposes another date (rescheduled) or declines.
 * rescheduled → the customer approves (confirmed, or paid if they'd already paid) or declines (cancelled).
 * confirmed → paid (admin confirms the transfer) → completed.
 * Unpaid bookings are cancelled automatically at the end of the day after the scheduled date.
 */
export type BookingStatus = "requested" | "rescheduled" | "confirmed" | "paid" | "completed" | "declined" | "cancelled";
export type BookingCancelReason = "declined_reschedule" | "expired" | "admin";

export type BookingAddress = { address: string; city: string; region: string };

export type Booking = {
  id: string;
  /** Also the bank transfer reference, e.g. "SV-261206-4F2A9C". */
  bookingNumber: string;
  userId?: string;
  email: string;
  name: string;
  phone: string;
  /** Snapshot of the service when it was booked. */
  service: { id: string; title: string; price: number; priceFrom: boolean; duration?: string };
  mode: ServiceMode;
  /** Home service only. */
  address?: BookingAddress;
  /** Office visits: the shop's details when the booking was made. */
  officeLocation?: PickupLocation;
  /** Scheduled day ("YYYY-MM-DD") and time ("HH:mm"), Lagos time. */
  date: string;
  time: string;
  notes?: string;
  /** While `rescheduled`: the new day and time the admin proposed. */
  proposed?: { date: string; time: string };
  /** Set when the admin accepts or proposes a new date. */
  serviceFee?: number;
  homeFee?: number;
  total?: number;
  /** The admin's latest note to the customer (e.g. why they declined). */
  adminNote?: string;
  status: BookingStatus;
  paymentStatus: "unpaid" | "paid";
  cancelReason?: BookingCancelReason;
  createdAt: TimeStamp;
  updatedAt: TimeStamp;
};

/* ─────────────────────────────── Users ─────────────────────────────── */

export type UserRole = "admin" | "customer";

export type User = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: TimeStamp;
  updatedAt: TimeStamp;
};

/** A user record that is safe to send to the client (no password hash). */
export type SafeUser = User;

/* ────────────────────────────── Support ────────────────────────────── */

/** open = waiting on the store; answered = waiting on the customer; closed = done. */
export type SupportTicketStatus = "open" | "answered" | "closed";
export type SupportTopic = "order" | "payment" | "delivery" | "product" | "account" | "other";

export type SupportMessage = {
  id: string;
  author: "customer" | "admin";
  /** Customer's name, or the admin's name for staff replies. */
  authorName: string;
  body: string;
  createdAt: TimeStamp;
};

export type SupportTicketSummary = {
  id: string;
  ticketNumber: string;
  subject: string;
  topic: SupportTopic;
  /** Linked order, if the customer picked one. */
  orderNumber?: string;
  status: SupportTicketStatus;
  customerName: string;
  customerEmail: string;
  messageCount: number;
  lastMessagePreview: string;
  lastMessageAuthor: SupportMessage["author"];
  lastMessageAt: TimeStamp;
  /** Unread for whoever is viewing: the customer (account) or the admins (dashboard). */
  unread: boolean;
  createdAt: TimeStamp;
};

export type SupportTicket = SupportTicketSummary & { messages: SupportMessage[] };

export type DBSupportTicket = DBDoc & {
  ticketNumber: string;
  user: Types.ObjectId;
  customerName: string;
  customerEmail: string;
  subject: string;
  topic: SupportTopic;
  orderNumber?: string;
  status: SupportTicketStatus;
  messages: { _id: Types.ObjectId; author: SupportMessage["author"]; authorName: string; body: string; createdAt: Date }[];
  lastMessageAt: Date;
  adminUnread: boolean;
  customerUnread: boolean;
};

export type AdminNotificationType =
  | "order_placed"
  | "low_stock"
  | "out_of_stock"
  | "support_ticket"
  | "support_message"
  | "booking_request"
  | "booking_update";

/** An item in the admin notification bell. */
export type AdminNotificationItem = {
  id: string;
  type: AdminNotificationType;
  title: string;
  message: string;
  url: string;
  read: boolean;
  createdAt: TimeStamp;
};

/** An entry in a customer's address book. */
export type SavedAddress = {
  id: string;
  name: string;
  phone: string;
  address: string;
  city: string;
  /** State, e.g. Lagos. */
  region: string;
  isDefault: boolean;
};

/* ─────────────────────────────── Misc ──────────────────────────────── */

export type PageSearchParams = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly status: "fail" | "error";
  public readonly isOperational: boolean;

  constructor(message: string, statusCode = 500, isOperational = true) {
    super(message);

    this.statusCode = statusCode;
    this.status = statusCode >= 500 ? "error" : "fail";
    this.name = this.constructor.name;
    this.isOperational = isOperational;

    Object.setPrototypeOf(this, new.target.prototype);

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

export type InputField = {
  type: HTMLInputTypeAttribute;
  name: string;
  id: string;
  placeholder?: string;
  label?: string;
};

/* ──────────────────── Database (lean) document shapes ──────────────────── */

type DBDoc = {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type DBUser = DBDoc & {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  isActive: boolean;
  addresses?: (Omit<SavedAddress, "id"> & { _id: Types.ObjectId })[];
  /** Product ids, most recently added last. */
  wishlist?: Types.ObjectId[];
};

export type DBProduct = DBDoc & {
  title: string;
  description: string;
  /** Price, category and inventory may be missing on drafts. */
  price?: number;
  category?: ProductCategory;
  inventory?: number;
  status: ProductStatus;
  collections: (ProductCollectionRef & { _id?: Types.ObjectId })[];
  /** Missing on products created before galleries existed. */
  images?: string[];
  variants: { _id: Types.ObjectId; label: string; mediaUrl: string; price?: number }[];
};

export type DBCollection = DBDoc & {
  label: string;
  slug: string;
  mediaUrl?: string;
};

export type DBOrder = DBDoc & {
  orderNumber: string;
  user?: Types.ObjectId;
  email: string;
  items: (Omit<OrderItem, "productId" | "variantId"> & {
    product: Types.ObjectId;
    variant?: Types.ObjectId;
  })[];
  /** Missing on orders placed before store pickup existed (= delivery). */
  fulfillment?: FulfillmentType;
  shippingAddress: Partial<ShippingAddress> & LegacyShippingAddress;
  shippingMethod: Order["shippingMethod"];
  pickupLocation?: PickupLocation;
  subtotal: number;
  shippingFee: number;
  tax: number;
  total: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  inventoryDeducted?: boolean;
};

export type DBService = DBDoc & Omit<Service, "id" | "createdAt" | "updatedAt">;

export type DBBooking = DBDoc &
  Omit<Booking, "id" | "userId" | "service" | "createdAt" | "updatedAt"> & {
    user?: Types.ObjectId;
    service: Omit<Booking["service"], "id"> & { id: Types.ObjectId };
    /** When the booking is due ("date" + "time" in Lagos). */
    scheduledAt: Date;
    /** Unpaid bookings are cancelled automatically from this moment. */
    expiresAt: Date;
  };

export type DBPasswordResetToken = DBDoc & {
  user: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
};
