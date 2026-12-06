import "server-only";
import { getAdminNotificationEmail, sendEmail } from "./email";
import { formatBookingSlot } from "./booking-dates";
import { adminBookingResponseEmail, adminNewBookingEmail, supportAdminEmail } from "./email/templates";
import { connectDB } from "./mongodb";
import { sendAdminPush } from "./push";
import { formatPrice } from "./utils";
import type { AdminNotificationType, Booking, Order } from "./types";
import AdminNotification from "@/models/AdminNotification";
import Product from "@/models/Product";
import User from "@/models/User";

/** At or below this many units, admins get a "low stock" notification. */
export const LOW_STOCK_LEVEL = 5;

type NotificationInput = {
  type: AdminNotificationType;
  title: string;
  message: string;
  url: string;
};

/**
 * Adds a bell notification for admins and pushes it to their subscribed devices.
 * Never throws: run it inside `after()` so it can't affect the customer's request.
 */
export async function notifyAdmins(input: NotificationInput) {
  try {
    await connectDB();
    await AdminNotification.create(input);
  } catch (error) {
    console.error("notifyAdmins: couldn't save notification:", error);
  }
  await sendAdminPush({ title: input.title, body: input.message, url: input.url, tag: input.type });
}

export function notifyNewOrder(order: Order) {
  const items = order.items.reduce((n, i) => n + i.quantity, 0);
  return notifyAdmins({
    type: "order_placed",
    title: `New order ${order.orderNumber}`,
    message: `${order.shippingAddress.name} ordered ${items} item${items === 1 ? "" : "s"} · ${formatPrice(order.total)}. Awaiting bank transfer.`,
    url: "/admin/orders?status=pending",
  });
}

/**
 * Where admin emails go: ADMIN_NOTIFICATION_EMAIL when set, otherwise every
 * active admin account.
 */
async function adminInboxes(): Promise<string[]> {
  const configured = getAdminNotificationEmail();
  if (configured) return [configured];
  try {
    await connectDB();
    const admins = await User.find({ role: "admin", isActive: { $ne: false } }).select("email").lean<{ email: string }[]>();
    return admins.map((a) => a.email);
  } catch (error) {
    console.error("adminInboxes failed:", error);
    return [];
  }
}

type SupportEvent = {
  ticket: { id: string; ticketNumber: string; subject: string; customerName: string; customerEmail: string; orderNumber?: string };
  message: string;
  /** true: a new ticket; false: a customer reply on an existing one. */
  isNew: boolean;
  appUrl: string;
};

/** A customer opened a ticket or replied: bell + push + email for admins. Never throws. */
export async function notifySupportActivity({ ticket, message, isNew, appUrl }: SupportEvent) {
  const preview = message.length > 120 ? `${message.slice(0, 117)}…` : message;
  await notifyAdmins({
    type: isNew ? "support_ticket" : "support_message",
    title: isNew ? `New ticket: ${ticket.subject}` : `${ticket.customerName} replied: ${ticket.subject}`,
    message: isNew ? `${ticket.customerName}: ${preview}` : preview,
    url: `/admin/support/${ticket.id}`,
  });

  const to = await adminInboxes();
  if (to.length) await sendEmail({ to, replyTo: ticket.customerEmail, ...supportAdminEmail(ticket, message, appUrl, isNew) });
}

/** After stock is taken (order marked paid): warn about products that are now low or sold out. */
export async function notifyLowStock(productIds: string[]) {
  try {
    await connectDB();
    const products = await Product.find({ _id: { $in: productIds }, inventory: { $lte: LOW_STOCK_LEVEL } })
      .select("title inventory")
      .lean<{ _id: { toString(): string }; title: string; inventory: number }[]>();

    for (const p of products) {
      const soldOut = p.inventory <= 0;
      await notifyAdmins({
        type: soldOut ? "out_of_stock" : "low_stock",
        title: soldOut ? `Sold out: ${p.title}` : `Low stock: ${p.title}`,
        message: soldOut
          ? "This product is now sold out. Restock it to keep selling."
          : `Only ${p.inventory} left in stock.`,
        url: `/admin/products/${p._id.toString()}/edit`,
      });
    }
  } catch (error) {
    console.error("notifyLowStock failed:", error);
  }
}

const bookingUrl = (booking: Booking) => `/admin/bookings?q=${encodeURIComponent(booking.bookingNumber)}`;

/** A customer booked a service: bell + push + email for admins. Never throws. */
export async function notifyNewBooking(booking: Booking, appUrl: string) {
  await notifyAdmins({
    type: "booking_request",
    title: `New booking: ${booking.service.title}`,
    message: `${booking.name} · ${formatBookingSlot(booking.date, booking.time)} · ${booking.mode === "home" ? "Home service" : "At the office"}. Accept, reschedule or decline.`,
    url: bookingUrl(booking),
  });
  const to = await adminInboxes();
  if (to.length) await sendEmail({ to, replyTo: booking.email, ...adminNewBookingEmail(booking, appUrl) });
}

/** The customer accepted or declined a new date the admin proposed. Never throws. */
export async function notifyBookingResponse(booking: Booking, appUrl: string, approved: boolean) {
  await notifyAdmins({
    type: "booking_update",
    title: `${booking.name} ${approved ? "accepted" : "declined"} the new date`,
    message: approved
      ? `${booking.service.title} is now on ${formatBookingSlot(booking.date, booking.time)}.`
      : `${booking.service.title} (${booking.bookingNumber}) was cancelled.`,
    url: bookingUrl(booking),
  });
  const to = await adminInboxes();
  if (to.length) await sendEmail({ to, replyTo: booking.email, ...adminBookingResponseEmail(booking, appUrl, approved) });
}
