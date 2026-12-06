import { isValidObjectId } from "mongoose";
import { z, type ZodType } from "zod";
import { sendError, type ActionError } from "./actions";
import { isDateString } from "./booking-dates";
import {
  BOOKING_TIME_SLOTS,
  MAX_DELIVERY_DAYS,
  PRODUCT_CATEGORY_IDS,
  SERVICE_MODES,
  SERVICE_STATUSES,
  SHIPPING_METHOD_IDS,
  SUPPORT_LIMITS,
  SUPPORT_TOPIC_IDS,
} from "./constants";

/** Validate untrusted input. Returns the parsed data, or an `ActionError` for the first issue. */
export function parseBody<T>(schema: ZodType<T>, payload: unknown): T | ActionError {
  const result = schema.safeParse(payload);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue.path.length ? String(issue.path[0]) : undefined;
    return sendError(issue.message, path);
  }

  return result.data;
}

/* ─────────────────────────────── Shared ─────────────────────────────── */

const emailSchema = z
  .string({ error: "Email is required" })
  .trim()
  .toLowerCase()
  .max(255, "Email is too long")
  .pipe(z.email("Enter a valid email address"));

const passwordSchema = z
  .string({ error: "Password is required" })
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters");

const objectIdSchema = z.string().refine((v) => isValidObjectId(v), "Invalid id");

const slugSchema = z
  .string()
  .trim()
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Invalid slug");

/* ──────────────────────────────── Auth ──────────────────────────────── */

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string({ error: "Password is required" }).min(1, "Password is required").max(128),
});

export const registerSchema = z
  .object({
    name: z.string({ error: "Name is required" }).trim().min(2, "Name is too short").max(100, "Name is too long"),
    email: emailSchema,
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "Passwords don't match", path: ["confirm"] });

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    token: z.string().regex(/^[a-f0-9]{64}$/, "This reset link is invalid or has expired"),
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "Passwords don't match", path: ["confirm"] });

export const changePasswordSchema = z
  .object({
    current: z.string({ error: "Enter your current password" }).min(1, "Enter your current password").max(128),
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "Passwords don't match", path: ["confirm"] })
  .refine((d) => d.password !== d.current, {
    message: "Choose a password different from your current one",
    path: ["password"],
  });

/* ────────────────────────────── Products ────────────────────────────── */

export const productFiltersSchema = z
  .object({
    query: z.string().trim().max(100).default(""),
    categories: z.array(z.enum(PRODUCT_CATEGORY_IDS)).max(PRODUCT_CATEGORY_IDS.length).default([]),
    collections: z.array(slugSchema).max(20).default([]),
    minPrice: z.number().finite().min(0).default(0),
    maxPrice: z.number().finite().min(0).default(Number.MAX_SAFE_INTEGER),
    sort: z.enum(["featured", "newest", "price-asc", "price-desc"]).default("featured"),
  })
  .refine((f) => f.minPrice <= f.maxPrice, { message: "Minimum price exceeds maximum", path: ["minPrice"] });

export const cursorSchema = z.string().max(500).nullable();

export const searchQuerySchema = z.string().trim().min(1).max(100);

/* ─────────────────────────────── Orders ─────────────────────────────── */

const requiredText = (label: string, max = 120) =>
  z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).max(max, `${label} is too long`);

export const shippingAddressSchema = z.object({
  name: requiredText("Full name", 100),
  address: requiredText("Address", 200),
  city: requiredText("City"),
  region: requiredText("State"),
  phone: requiredText("Phone", 30),
});

/** Store pickup: no address, just who's collecting and how to reach them. */
export const pickupContactSchema = z.object({
  name: requiredText("Full name", 100),
  phone: requiredText("Phone", 30),
});

const orderItemsSchema = z
    .array(
      z.object({
        productId: objectIdSchema,
        variantId: objectIdSchema.optional(),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .min(1, "Your cart is empty")
    .max(50, "Too many items in one order");

/** The signed order ID picked at the payment step (see `reserveOrderNumberAction`). */
const reservationSchema = z.string().max(1_000).optional();

export const placeOrderSchema = z.discriminatedUnion("fulfillment", [
  z.object({
    fulfillment: z.literal("delivery"),
    reservation: reservationSchema,
    email: emailSchema,
    items: orderItemsSchema,
    shippingAddress: shippingAddressSchema,
    shippingMethod: z.enum(SHIPPING_METHOD_IDS),
  }),
  z.object({
    fulfillment: z.literal("pickup"),
    reservation: reservationSchema,
    email: emailSchema,
    items: orderItemsSchema,
    contact: pickupContactSchema,
  }),
], { error: "Choose delivery or store pickup" });

export type PlaceOrderInput = z.input<typeof placeOrderSchema>;

/* ─────────────────────────────── Account ─────────────────────────────── */

export const savedAddressSchema = z.object({
  /** Present when editing an existing address. */
  id: objectIdSchema.optional(),
  name: requiredText("Full name", 100),
  phone: requiredText("Phone", 30),
  address: requiredText("Address", 200),
  city: requiredText("City"),
  region: requiredText("State"),
  isDefault: z.boolean().default(false),
});

export type SavedAddressInput = z.input<typeof savedAddressSchema>;



/* ───────────────────────────── Admin: products ───────────────────────────── */

/** Form inputs arrive as strings; "" means "not provided". */
const formNumber = (label: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? (v.trim() === "" ? undefined : Number(v.replace(/,/g, ""))) : v),
    z.number({ error: `${label} is required` }).finite(`${label} must be a number`),
  );

const httpsUrlSchema = z
  .string()
  .trim()
  .max(2000, "Image URL is too long")
  .refine((v) => {
    try {
      return new URL(v).protocol === "https:";
    } catch {
      return false;
    }
  }, "Image URL must be a valid https:// link");

export const createProductSchema = z.object({
  title: requiredText("Title", 150).pipe(z.string().min(2, "Title is too short")),
  /** HTML from the rich-text editor; sanitized before saving. */
  description: z.string().max(20_000, "Description is too long").default(""),
  category: z.enum(PRODUCT_CATEGORY_IDS, { error: "Choose a category" }),
  price: formNumber("Price").pipe(z.number().positive("Price must be greater than 0").max(1_000_000_000)),
  inventory: formNumber("Inventory").pipe(
    z.number().int("Inventory must be a whole number").min(0, "Inventory can't be negative").max(1_000_000),
  ),
  status: z.enum(["active", "inactive", "draft"], { error: "Choose a status" }),
  collections: z.array(slugSchema).max(20).default([]),
  /** Gallery photos (uploaded URLs), independent of options. The first is the cover. */
  images: z.array(httpsUrlSchema).max(12, "A product can have at most 12 gallery images").default([]),
  variants: z
    .array(
      z.object({
        /** Present when editing an existing option; keeps its id so carts/orders referencing it stay valid. */
        id: objectIdSchema.optional(),
        mediaUrl: httpsUrlSchema,
        label: z.string().trim().max(60, "Option name is too long").default(""),
        price: formNumber("Option price")
          .pipe(z.number().positive("Option price must be greater than 0").max(1_000_000_000))
          .optional(),
      }),
    )
    .max(10, "A product can have at most 10 options")
    .default([]),
});

/**
 * Drafts can be saved unfinished: only the title is required. Anything else
 * that is filled in is still checked. Blank fields arrive as `undefined`.
 */
export const draftProductSchema = createProductSchema.extend({
  category: createProductSchema.shape.category.optional(),
  price: createProductSchema.shape.price.optional(),
  inventory: createProductSchema.shape.inventory.optional(),
  status: z.literal("draft"),
});

export type CreateProductInput = z.output<typeof createProductSchema> | z.output<typeof draftProductSchema>;

/* ─────────────────────────── Admin: collections ─────────────────────────── */

export const createCollectionSchema = z.object({
  label: requiredText("Name", 60).pipe(z.string().min(2, "Name is too short")),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Slug is too short")
    .max(60, "Slug is too long")
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens"),
  mediaUrl: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((v) => v || undefined),
});

/* ─────────────────────────── Admin: settings ─────────────────────────── */

const deliveryDays = (label: string) =>
  formNumber(label).pipe(z.number().int(`${label} must be a whole number`).min(0).max(MAX_DELIVERY_DAYS));

const deliveryOptionSchema = (name: string) =>
  z
    .object({
      price: formNumber(`${name} delivery price`).pipe(
        z
          .number()
          .min(0, `${name} delivery price can't be negative`)
          .max(10_000_000, `${name} delivery price is too high`)
          // Keeps order totals payable in naira notes (prices are rounded to ₦50 too).
          .refine((n) => n % 50 === 0, `${name} delivery price must end in 00 or 50 (e.g. 5,000 or 5,050)`),
      ),
      minDays: deliveryDays(`${name} delivery "from" days`),
      maxDays: deliveryDays(`${name} delivery "to" days`),
    })
    .refine((o) => o.maxDays >= o.minDays, {
      message: `${name} delivery: "To" can't be earlier than "From"`,
      path: ["maxDays"],
    });

export const deliverySettingsSchema = z.object({
  standard: deliveryOptionSchema("Standard"),
  express: deliveryOptionSchema("Express"),
});

/** Free standard delivery from this subtotal; empty = turned off (null). */
export const freeShippingThresholdSchema = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z
    .union([
      z.null(),
      formNumber("Free delivery amount").pipe(
        z.number().positive("Free delivery amount must be more than 0").max(1_000_000_000, "Free delivery amount is too high"),
      ),
    ]),
);

/** Bank account customers transfer to. All three fields, or none (not set up yet). */
export const bankDetailsSchema = z
  .object({
    bankName: z.string().trim().max(80, "Bank name is too long"),
    accountNumber: z.string().trim().max(20),
    accountName: z.string().trim().max(100, "Account name is too long"),
  })
  .transform((b, ctx) => {
    if (!b.bankName && !b.accountNumber && !b.accountName) return null;
    if (!b.bankName) ctx.addIssue({ code: "custom", message: "Enter the bank name", path: ["bankName"] });
    else if (!/^\d{10}$/.test(b.accountNumber))
      ctx.addIssue({ code: "custom", message: "Account number must be 10 digits", path: ["accountNumber"] });
    else if (!b.accountName) ctx.addIssue({ code: "custom", message: "Enter the account name", path: ["accountName"] });
    return b;
  });

/** Store pickup location. Address and phone, or nothing at all (pickup turned off). */
export const pickupLocationSchema = z
  .object({
    address: z.string().trim().max(300, "Pickup address is too long"),
    phone: z.string().trim().max(30, "Phone number is too long"),
    email: z.string().trim().max(255, "Email is too long"),
    hours: z.string().trim().max(120, "Opening hours are too long"),
  })
  .transform((p, ctx) => {
    if (!p.address && !p.phone && !p.email && !p.hours) return null;
    if (!p.address) ctx.addIssue({ code: "custom", message: "Enter the pickup address", path: ["pickupAddress"] });
    else if (!p.phone) ctx.addIssue({ code: "custom", message: "Enter a phone number customers can call", path: ["pickupPhone"] });
    else if (p.email && !z.email().safeParse(p.email).success)
      ctx.addIssue({ code: "custom", message: "Enter a valid email address", path: ["pickupEmail"] });
    return {
      address: p.address,
      phone: p.phone,
      ...(p.email && { email: p.email.toLowerCase() }),
      ...(p.hours && { hours: p.hours }),
    };
  });

export const storeSettingsSchema = z.object({
  delivery: deliverySettingsSchema,
  bank: bankDetailsSchema,
});

/* ─────────────────────────────── Support ─────────────────────────────── */

const supportMessageBody = z
  .string({ error: "Write a message" })
  .trim()
  .min(2, "Write a message")
  .max(SUPPORT_LIMITS.messageLength, `Messages can be up to ${SUPPORT_LIMITS.messageLength.toLocaleString()} characters`);

export const createTicketSchema = z.object({
  topic: z.enum(SUPPORT_TOPIC_IDS, { error: "Choose what this is about" }),
  subject: requiredText("Subject", SUPPORT_LIMITS.subjectLength).pipe(z.string().min(3, "Subject is too short")),
  /** Optional: one of the customer's own orders (checked in the action). */
  orderNumber: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => v || undefined),
  message: supportMessageBody,
});

export type CreateTicketInput = z.input<typeof createTicketSchema>;

export const ticketMessageSchema = z.object({
  ticketId: objectIdSchema,
  message: supportMessageBody,
});

/* ─────────────────────────────── Services ─────────────────────────────── */

const moneySchema = (label: string) =>
  formNumber(label).pipe(z.number().min(0, `${label} can't be negative`).max(1_000_000_000, `${label} is too high`));

/** Admin → Services form. */
export const serviceSchema = z.object({
  title: requiredText("Name", 120).pipe(z.string().min(2, "Name is too short")),
  description: z.string().trim().max(2_000, "Description is too long").default(""),
  price: moneySchema("Price").pipe(z.number().positive("Price must be greater than 0")),
  priceFrom: z.boolean().default(false),
  duration: z
    .string()
    .trim()
    .max(60, "Duration is too long")
    .optional()
    .transform((v) => v || undefined),
  mediaUrl: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((v) => v || undefined),
  modes: z
    .array(z.enum(SERVICE_MODES))
    .min(1, "Choose at least one place this service can be done")
    .transform((modes) => SERVICE_MODES.filter((m) => modes.includes(m))),
  status: z.enum(SERVICE_STATUSES, { error: "Choose whether the service is shown" }),
});

export type ServiceInput = z.output<typeof serviceSchema>;

const bookingDateSchema = z.string().refine(isDateString, "Choose a date");
const bookingTimeSchema = z.string().refine((t) => BOOKING_TIME_SLOTS.includes(t), "Choose a time");
const optionalNote = (max = 1_000) =>
  z
    .string()
    .trim()
    .max(max, `Keep the note under ${max.toLocaleString()} characters`)
    .optional()
    .transform((v) => v || undefined);

const bookingBase = {
  serviceId: objectIdSchema,
  date: bookingDateSchema,
  time: bookingTimeSchema,
  name: requiredText("Full name", 100),
  phone: requiredText("Phone", 30),
  email: emailSchema,
  notes: optionalNote(),
};

/** Customer booking form. Home service needs an address; office visits don't. */
export const createBookingSchema = z.discriminatedUnion(
  "mode",
  [
    z.object({
      ...bookingBase,
      mode: z.literal("home"),
      address: z.object({
        address: requiredText("Address", 200),
        city: requiredText("City"),
        region: requiredText("State"),
      }),
    }),
    z.object({ ...bookingBase, mode: z.literal("office") }),
  ],
  { error: "Choose where you'd like the service" },
);

export type CreateBookingInput = z.input<typeof createBookingSchema>;

/** Fees the admin sets when accepting or proposing a new date. */
const bookingFees = {
  serviceFee: moneySchema("Service price"),
  /** Home service only; empty = no extra charge. */
  homeFee: z.preprocess((v) => (v === "" || v == null ? 0 : v), moneySchema("Home visit fee")),
};

export const acceptBookingSchema = z.object({
  bookingId: objectIdSchema,
  ...bookingFees,
  note: optionalNote(),
});

export const rescheduleBookingSchema = z.object({
  bookingId: objectIdSchema,
  date: bookingDateSchema,
  time: bookingTimeSchema,
  // Not sent once the booking is paid (the price is fixed by then).
  serviceFee: bookingFees.serviceFee.optional(),
  homeFee: bookingFees.homeFee.optional(),
  note: optionalNote(),
});

/** Decline or cancel, with an optional reason for the customer. */
export const bookingNoteSchema = z.object({
  bookingId: objectIdSchema,
  note: optionalNote(),
});

/** Admin → Settings: days customers can't book. */
export const blockedDatesSchema = z
  .array(bookingDateSchema)
  .max(366, "That's too many blocked days. Remove some past ones.")
  .transform((days) => [...new Set(days)].sort());
