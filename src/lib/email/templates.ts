import "server-only";
import { formatBookingSlot } from "../booking-dates";
import type { BankDetails, Booking, Order, OrderStatus, PickupLocation } from "../types";
import { addedVat, formatPrice, formatServicePrice } from "../utils";
import type { EmailMessage } from "./index";

/**
 * Email templates: plain HTML with inline styles (what email clients support)
 * plus a text version. Every interpolated value goes through `esc()`.
 */

const BRAND = "Terms Gadgets";

type Template = Omit<EmailMessage, "to" | "replyTo">;

const esc = (value: string | number | undefined | null) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

function button(href: string, label: string) {
  return `<a href="${esc(href)}" style="display:inline-block;background:#000;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:999px">${esc(label)}</a>`;
}

function layout({ preheader, heading, body }: { preheader: string; heading: string; body: string }) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(heading)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#121212">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden">
        <tr><td style="background:#0a0a0a;padding:20px 28px;color:#fff;font-family:Georgia,'Times New Roman',serif;font-size:20px">${BRAND}</td></tr>
        <tr><td style="padding:28px">
          <h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:normal">${esc(heading)}</h1>
          ${body}
        </td></tr>
        <tr><td style="padding:18px 28px;border-top:1px solid #eee;font-size:12px;color:#7c7c7c">
          You're receiving this email because of activity on your ${BRAND} account.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

const p = (html: string) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6">${html}</p>`;

function itemsTable(order: Order) {
  const rows = order.items
    .map(
      (item) => `<tr>
        <td style="padding:8px 0;font-size:14px">${esc(item.title)}${
          item.variantLabel && item.variantLabel !== "Default"
            ? `<br><span style="color:#7c7c7c;font-size:12px">${esc(item.variantLabel)}</span>`
            : ""
        }</td>
        <td style="padding:8px 0;font-size:14px;color:#7c7c7c;text-align:center">× ${item.quantity}</td>
        <td style="padding:8px 0;font-size:14px;text-align:right">${esc(formatPrice(item.unitPrice * item.quantity))}</td>
      </tr>`,
    )
    .join("");

  const total = (label: string, value: string, strong = false) =>
    `<tr><td colspan="2" style="padding:4px 0;font-size:14px;${strong ? "font-weight:700" : "color:#7c7c7c"}">${label}</td><td style="padding:4px 0;font-size:14px;text-align:right;${strong ? "font-weight:700" : ""}">${esc(value)}</td></tr>`;

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;border-top:1px solid #eee;border-bottom:1px solid #eee">
    ${rows}
    <tr><td colspan="3" style="border-top:1px solid #eee;padding-top:8px"></td></tr>
    ${total("Subtotal", formatPrice(order.subtotal))}
    ${total("Shipping", order.shippingFee === 0 ? "Free" : formatPrice(order.shippingFee))}
    ${addedVat(order) > 0 ? total("VAT", formatPrice(addedVat(order))) : ""}
    ${total("Total", formatPrice(order.total), true)}
  </table>`;
}

function addressBlock(order: Order) {
  const a = order.shippingAddress;
  const lines = [a.name, a.address, [a.city, a.region].filter(Boolean).join(", "), a.phone];
  return `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#444">${lines.filter(Boolean).map(esc).join("<br>")}</p>`;
}

/** Pickup orders: where to collect the order and how to reach the shop. */
function pickupBlock(order: Order) {
  const loc = order.pickupLocation;
  if (!loc) return "";
  const lines = [
    esc(loc.address),
    `Phone: ${esc(loc.phone)}`,
    ...(loc.email ? [`Email: ${esc(loc.email)}`] : []),
    ...(loc.hours ? [`Opening hours: ${esc(loc.hours)}`] : []),
  ];
  return (
    `<p style="margin:0 0 6px;font-size:13px;font-weight:600">Collect your order from</p>` +
    `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#444">${lines.join("<br>")}</p>`
  );
}

function pickupText(order: Order) {
  const loc = order.pickupLocation;
  if (!loc) return "";
  return [
    "Collect your order from:",
    loc.address,
    `Phone: ${loc.phone}`,
    ...(loc.email ? [`Email: ${loc.email}`] : []),
    ...(loc.hours ? [`Opening hours: ${loc.hours}`] : []),
  ].join("\n");
}

const isPickup = (order: Order) => order.fulfillment === "pickup";

const itemsText = (order: Order) =>
  [
    ...order.items.map((i) => `- ${i.title}${i.variantLabel && i.variantLabel !== "Default" ? ` (${i.variantLabel})` : ""} × ${i.quantity}: ${formatPrice(i.unitPrice * i.quantity)}`),
    `Subtotal: ${formatPrice(order.subtotal)}`,
    `Shipping: ${order.shippingFee === 0 ? "Free" : formatPrice(order.shippingFee)}`,
    // Only older orders had VAT added on top; current prices already include it.
    ...(addedVat(order) > 0 ? [`VAT: ${formatPrice(addedVat(order))}`] : []),
    `Total: ${formatPrice(order.total)}`,
  ].join("\n");

/* ─────────────────────────────── Templates ─────────────────────────────── */

export function passwordResetEmail({ resetUrl, ttlMinutes }: { resetUrl: string; ttlMinutes: number }): Template {
  return {
    subject: `Reset your ${BRAND} password`,
    html: layout({
      preheader: "Use this link to choose a new password.",
      heading: "Reset your password",
      body:
        p("We received a request to reset the password for your account. Click the button below to choose a new one.") +
        `<p style="margin:0 0 20px">${button(resetUrl, "Choose a new password")}</p>` +
        p(`This link expires in ${ttlMinutes} minutes and can only be used once.`) +
        p(`<span style="color:#7c7c7c;font-size:13px">If you didn't ask for this, you can ignore this email — your password won't change.</span>`),
    }),
    text: `Reset your ${BRAND} password\n\nChoose a new password here (expires in ${ttlMinutes} minutes):\n${resetUrl}\n\nIf you didn't ask for this, ignore this email.`,
  };
}

/** First name for greetings ("Ada" from "Ada Obi"). */
const firstName = (order: Order) => order.shippingAddress.name.split(/\s+/)[0] || "there";

function transferBlock(order: Order, bank: BankDetails) {
  const row = (label: string, value: string) =>
    `<tr><td style="padding:3px 0;font-size:13px;color:#7c7c7c">${label}</td><td style="padding:3px 0;font-size:14px;text-align:right;font-weight:600">${esc(value)}</td></tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;padding:14px 16px;background:#f7f7f5;border-radius:12px">
    ${row("Amount", formatPrice(order.total))}
    ${row("Bank", bank.bankName)}
    ${row("Account number", bank.accountNumber)}
    ${row("Account name", bank.accountName)}
    ${row("Reference", order.orderNumber)}
  </table>`;
}

export function orderConfirmationEmail(order: Order, appUrl: string, bank: BankDetails): Template {
  const name = firstName(order);
  return {
    subject: `Order ${order.orderNumber} received`,
    html: layout({
      preheader: `We've received your order ${order.orderNumber}.`,
      heading: "Thanks for your order",
      body:
        p(`Hi ${esc(name)}, we've received your order <strong>${esc(order.orderNumber)}</strong>. If you haven't already, please transfer the total to the account below, using your order number as the reference. We'll confirm once the payment arrives and email you again when your order is ${isPickup(order) ? "ready to collect" : "on its way"}.`) +
        referenceNotice(order.orderNumber, "order") +
        transferBlock(order, bank) +
        itemsTable(order) +
        (isPickup(order)
          ? pickupBlock(order) +
            p(`<span style="color:#7c7c7c;font-size:13px">Bring your order number when you come. If you have any questions, call or email us using the details above.</span>`)
          : `<p style="margin:0 0 6px;font-size:13px;font-weight:600">Delivering to</p>` +
            addressBlock(order) +
            p(`<span style="color:#7c7c7c;font-size:13px">${esc(order.shippingMethod.name)} delivery</span>`)) +
        `<p style="margin:0">${button(appUrl, "Continue shopping")}</p>`,
    }),
    text: `Hi ${name},\n\nWe've received your order ${order.orderNumber}.\n\n${referenceNoticeText(order.orderNumber, "order")}\n\nIf you haven't already, please transfer ${formatPrice(order.total)} to:\nBank: ${bank.bankName}\nAccount number: ${bank.accountNumber}\nAccount name: ${bank.accountName}\nReference: ${order.orderNumber}\n\n${itemsText(order)}\n\n${isPickup(order) ? `${pickupText(order)}\n\nWe'll confirm once the payment arrives and email you again when your order is ready to collect.` : "We'll confirm once the payment arrives and email you again when it ships."}\n${appUrl}`,
  };
}

export function adminNewOrderEmail(order: Order, appUrl: string): Template {
  const customer = order.shippingAddress.name;
  return {
    subject: `New order ${order.orderNumber} — ${formatPrice(order.total)}`,
    html: layout({
      preheader: `${customer} placed an order for ${formatPrice(order.total)}.`,
      heading: `New order ${order.orderNumber}`,
      body:
        p(`<strong>${esc(customer)}</strong> (${esc(order.email)}) placed an order${isPickup(order) ? ` for <strong>store pickup</strong> (phone: ${esc(order.shippingAddress.phone)})` : ""}.`) +
        itemsTable(order) +
        `<p style="margin:0">${button(`${appUrl}/admin/orders`, "Open orders")}</p>`,
    }),
    text: `New order ${order.orderNumber} from ${customer} (${order.email})${isPickup(order) ? ` for store pickup (phone: ${order.shippingAddress.phone})` : ""}\n\n${itemsText(order)}\n\n${appUrl}/admin/orders`,
  };
}

const STATUS_COPY: Partial<Record<OrderStatus, { subject: string; heading: string; message: string }>> = {
  paid: {
    subject: "Payment confirmed",
    heading: "Payment confirmed",
    message: "We've confirmed your payment and we're getting your order ready.",
  },
  shipped: {
    subject: "Your order is on its way",
    heading: "Your order is on its way",
    message: "Good news — your order has been handed to our delivery partner.",
  },
  delivered: {
    subject: "Your order was delivered",
    heading: "Delivered",
    message: "Your order has been delivered. We hope you enjoy your new gadgets!",
  },
  cancelled: {
    subject: "Your order was cancelled",
    heading: "Order cancelled",
    message: "Your order has been cancelled. If you were charged, the payment will be refunded. Reply to this email if you have any questions.",
  },
};

/** Pickup orders aren't shipped or delivered: "shipped" means ready to collect, "delivered" means collected. */
const PICKUP_STATUS_COPY: Partial<Record<OrderStatus, { subject: string; heading: string; message: string }>> = {
  shipped: {
    subject: "Your order is ready for pickup",
    heading: "Ready for pickup",
    message: "Good news — your order is ready. Come by the shop with your order number to collect it.",
  },
  delivered: {
    subject: "Your order was collected",
    heading: "Collected",
    message: "Your order has been collected. We hope you enjoy your new gadgets!",
  },
};

/** Customer update after an admin changes the order status. `null` for statuses that don't notify. */
export function orderStatusEmail(order: Order, appUrl: string): Template | null {
  const copy = (isPickup(order) && PICKUP_STATUS_COPY[order.status]) || STATUS_COPY[order.status];
  const pickupInfo = isPickup(order) && order.status === "shipped";
  if (!copy) return null;
  return {
    subject: `${copy.subject} · ${order.orderNumber}`,
    html: layout({
      preheader: copy.message,
      heading: copy.heading,
      body:
        p(`Hi ${esc(firstName(order))}, ${esc(copy.message)}`) +
        p(`Order <strong>${esc(order.orderNumber)}</strong>`) +
        (pickupInfo ? pickupBlock(order) : "") +
        itemsTable(order) +
        `<p style="margin:0">${button(appUrl, `Visit ${BRAND}`)}</p>`,
    }),
    text: `Hi ${firstName(order)},\n\n${copy.message}\n\nOrder ${order.orderNumber}\n\n${pickupInfo ? `${pickupText(order)}\n\n` : ""}${itemsText(order)}\n\n${appUrl}`,
  };
}

/* ─────────────────────────────── Support ─────────────────────────────── */

/** A message quoted in an email, keeping the sender's line breaks. */
function quote(body: string) {
  return `<div style="margin:0 0 20px;padding:14px 16px;background:#f7f7f5;border-left:3px solid #0a0a0a;border-radius:8px;font-size:14px;line-height:1.6;color:#333;white-space:pre-wrap">${esc(body)}</div>`;
}

type TicketInfo = { id: string; ticketNumber: string; subject: string; customerName: string; customerEmail: string; orderNumber?: string };

/** To admins: a customer opened a ticket (`isNew`) or replied to one. */
export function supportAdminEmail(ticket: TicketInfo, message: string, appUrl: string, isNew: boolean): Template {
  const link = `${appUrl}/admin/support/${ticket.id}`;
  const what = isNew ? "opened a support ticket" : "replied to their support ticket";
  return {
    subject: isNew
      ? `New support ticket ${ticket.ticketNumber}: ${ticket.subject}`
      : `New reply on ${ticket.ticketNumber}: ${ticket.subject}`,
    html: layout({
      preheader: `${ticket.customerName} ${what}.`,
      heading: isNew ? "New support ticket" : "New customer reply",
      body:
        p(`<strong>${esc(ticket.customerName)}</strong> (${esc(ticket.customerEmail)}) ${what}.`) +
        p(
          `<span style="color:#7c7c7c;font-size:13px">${esc(ticket.ticketNumber)} · ${esc(ticket.subject)}${
            ticket.orderNumber ? ` · Order ${esc(ticket.orderNumber)}` : ""
          }</span>`,
        ) +
        quote(message) +
        `<p style="margin:0">${button(link, "Open ticket")}</p>`,
    }),
    text: `${ticket.customerName} (${ticket.customerEmail}) ${what}.\n\n${ticket.ticketNumber} · ${ticket.subject}${
      ticket.orderNumber ? ` · Order ${ticket.orderNumber}` : ""
    }\n\n${message}\n\nReply: ${link}`,
  };
}

/** To the customer: the store replied to their ticket. Links straight to the conversation. */
export function supportReplyEmail(ticket: TicketInfo, reply: string, appUrl: string, closed: boolean): Template {
  const link = `${appUrl}/?support=${encodeURIComponent(ticket.id)}`;
  const name = ticket.customerName.split(/\s+/)[0] || "there";
  return {
    subject: `Re: ${ticket.subject} [${ticket.ticketNumber}]`,
    html: layout({
      preheader: `We've replied to your support request ${ticket.ticketNumber}.`,
      heading: "We've replied to your request",
      body:
        p(`Hi ${esc(name)}, our team has replied to <strong>${esc(ticket.subject)}</strong> (${esc(ticket.ticketNumber)}):`) +
        quote(reply) +
        p(
          closed
            ? "We've marked this request as resolved. If you need anything else, just reply in the conversation and it will reopen."
            : "You can reply in the conversation on our website.",
        ) +
        `<p style="margin:0">${button(link, "View conversation")}</p>`,
    }),
    text: `Hi ${name},\n\nOur team has replied to "${ticket.subject}" (${ticket.ticketNumber}):\n\n${reply}\n\n${
      closed ? "We've marked this request as resolved. Reply in the conversation to reopen it." : "Reply in the conversation:"
    }\n${link}`,
  };
}

/* ─────────────────────────────── Bookings ─────────────────────────────── */

/** Bold callout telling the customer to use their ID as the transfer reference. */
function referenceNotice(id: string, kind: "order" | "booking") {
  return `<p style="margin:0 0 16px;padding:12px 14px;background:#fff7e6;border:1px solid #f5c36b;border-radius:10px;font-size:14px;line-height:1.5;color:#5c3d00"><strong>Important: use your ${kind} ID <span style="font-size:16px">${esc(id)}</span> as the transfer reference</strong> (narration), so we can match your payment to your ${kind}.</p>`;
}

const referenceNoticeText = (id: string, kind: "order" | "booking") =>
  `IMPORTANT: use your ${kind} ID ${id} as the transfer reference (narration), so we can match your payment to your ${kind}.`;

const bookingLink = (booking: Booking, appUrl: string) => `${appUrl}/?booking=${encodeURIComponent(booking.id)}`;
const bookingFirstName = (booking: Booking) => booking.name.split(/\s+/)[0] || "there";

function locationLines(booking: Booking, office?: PickupLocation) {
  if (booking.mode === "home" && booking.address) {
    const a = booking.address;
    return ["Home service at:", a.address, [a.city, a.region].filter(Boolean).join(", ")];
  }
  const loc = office ?? booking.officeLocation;
  return [
    "At our office:",
    ...(loc ? [loc.address, `Phone: ${loc.phone}`, ...(loc.email ? [`Email: ${loc.email}`] : []), ...(loc.hours ? [`Opening hours: ${loc.hours}`] : [])] : []),
  ];
}

/** Service, when and where, and (once set) the price breakdown. */
function bookingSummary(booking: Booking, slot = { date: booking.date, time: booking.time }) {
  const row = (label: string, value: string, strong = false) =>
    `<tr><td style="padding:4px 0;font-size:13px;color:#7c7c7c;vertical-align:top">${label}</td><td style="padding:4px 0;font-size:14px;text-align:right;${strong ? "font-weight:700" : ""}">${value}</td></tr>`;
  const [where, ...lines] = locationLines(booking);
  const priced = booking.total != null;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;border-top:1px solid #eee;border-bottom:1px solid #eee;padding:8px 0">
    ${row("Booking ID", esc(booking.bookingNumber), true)}
    ${row("Service", esc(booking.service.title))}
    ${row("When", esc(formatBookingSlot(slot.date, slot.time)))}
    ${row(where.replace(/:$/, ""), lines.filter(Boolean).map(esc).join("<br>"))}
    ${
      priced
        ? row("Service price", esc(formatPrice(booking.serviceFee ?? 0))) +
          (booking.mode === "home" ? row("Home visit fee", esc(booking.homeFee ? formatPrice(booking.homeFee) : "Free")) : "") +
          row("Total", esc(formatPrice(booking.total!)), true)
        : row("Price", esc(formatServicePrice(booking.service)))
    }
  </table>`;
}

function bookingSummaryText(booking: Booking, slot = { date: booking.date, time: booking.time }) {
  return [
    `Booking ID: ${booking.bookingNumber}`,
    `Service: ${booking.service.title}`,
    `When: ${formatBookingSlot(slot.date, slot.time)}`,
    ...locationLines(booking).filter(Boolean),
    ...(booking.total != null
      ? [
          `Service price: ${formatPrice(booking.serviceFee ?? 0)}`,
          ...(booking.mode === "home" ? [`Home visit fee: ${booking.homeFee ? formatPrice(booking.homeFee) : "Free"}`] : []),
          `Total: ${formatPrice(booking.total)}`,
        ]
      : [`Price: ${formatServicePrice(booking.service)}`]),
  ].join("\n");
}

function bookingTransferBlock(booking: Booking, bank: BankDetails) {
  const row = (label: string, value: string) =>
    `<tr><td style="padding:3px 0;font-size:13px;color:#7c7c7c">${label}</td><td style="padding:3px 0;font-size:14px;text-align:right;font-weight:600">${esc(value)}</td></tr>`;
  return (
    referenceNotice(booking.bookingNumber, "booking") +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;padding:14px 16px;background:#f7f7f5;border-radius:12px">
    ${row("Amount", formatPrice(booking.total ?? 0))}
    ${row("Bank", bank.bankName)}
    ${row("Account number", bank.accountNumber)}
    ${row("Account name", bank.accountName)}
    ${row("Reference", booking.bookingNumber)}
  </table>`
  );
}

const bookingTransferText = (booking: Booking, bank: BankDetails) =>
  `${referenceNoticeText(booking.bookingNumber, "booking")}\n\nTransfer ${formatPrice(booking.total ?? 0)} to:\nBank: ${bank.bankName}\nAccount number: ${bank.accountNumber}\nAccount name: ${bank.accountName}\nReference: ${booking.bookingNumber}`;

const adminNoteBlock = (booking: Booking) =>
  booking.adminNote ? quote(booking.adminNote) : "";
const adminNoteText = (booking: Booking) => (booking.adminNote ? `Note from us:\n${booking.adminNote}\n\n` : "");

/** To the customer: we've got their request. */
export function bookingReceivedEmail(booking: Booking, appUrl: string): Template {
  const name = bookingFirstName(booking);
  return {
    subject: `Booking request ${booking.bookingNumber} received`,
    html: layout({
      preheader: `We've received your booking request for ${booking.service.title}.`,
      heading: "We've received your booking request",
      body:
        p(`Hi ${esc(name)}, thanks for booking <strong>${esc(booking.service.title)}</strong>. We'll check that we're available at the time you chose and email you to confirm.`) +
        bookingSummary(booking) +
        p(`<strong>You don't need to pay anything yet.</strong> Once we confirm, we'll send the final price${booking.mode === "home" ? " (including the home visit fee for your location)" : ""} and our bank details.`) +
        `<p style="margin:0">${button(bookingLink(booking, appUrl), "View your booking")}</p>`,
    }),
    text: `Hi ${name},\n\nThanks for booking ${booking.service.title}. We'll check that we're available and email you to confirm.\n\n${bookingSummaryText(booking)}\n\nYou don't need to pay anything yet. Once we confirm, we'll send the final price and our bank details.\n\n${bookingLink(booking, appUrl)}`,
  };
}

/** To admins: a new booking request. */
export function adminNewBookingEmail(booking: Booking, appUrl: string): Template {
  const link = `${appUrl}/admin/bookings?q=${encodeURIComponent(booking.bookingNumber)}`;
  return {
    subject: `New booking ${booking.bookingNumber}: ${booking.service.title}`,
    html: layout({
      preheader: `${booking.name} wants ${booking.service.title} on ${formatBookingSlot(booking.date, booking.time)}.`,
      heading: "New booking request",
      body:
        p(`<strong>${esc(booking.name)}</strong> (${esc(booking.email)}, ${esc(booking.phone)}) booked a service. Accept it, propose another date, or decline it.`) +
        bookingSummary(booking) +
        (booking.notes ? quote(booking.notes) : "") +
        `<p style="margin:0">${button(link, "Open booking")}</p>`,
    }),
    text: `${booking.name} (${booking.email}, ${booking.phone}) booked a service.\n\n${bookingSummaryText(booking)}${booking.notes ? `\n\nCustomer's note:\n${booking.notes}` : ""}\n\n${link}`,
  };
}

/** To admins: the customer approved or declined the new date. */
export function adminBookingResponseEmail(booking: Booking, appUrl: string, approved: boolean): Template {
  const link = `${appUrl}/admin/bookings?q=${encodeURIComponent(booking.bookingNumber)}`;
  const what = approved ? "accepted the new date" : "declined the new date, so the booking was cancelled";
  return {
    subject: `${booking.name} ${approved ? "accepted" : "declined"} the new date · ${booking.bookingNumber}`,
    html: layout({
      preheader: `${booking.name} ${what}.`,
      heading: approved ? "New date accepted" : "New date declined",
      body: p(`<strong>${esc(booking.name)}</strong> ${what}.`) + bookingSummary(booking) + `<p style="margin:0">${button(link, "Open booking")}</p>`,
    }),
    text: `${booking.name} ${what}.\n\n${bookingSummaryText(booking)}\n\n${link}`,
  };
}

/**
 * To the customer, after their booking changes: confirmed (with payment details),
 * new date proposed, declined, paid, completed or cancelled. `null` when nothing is sent.
 * `bank` is needed for "confirmed" (and a rescheduled, unpaid booking).
 */
export function bookingUpdateEmail(booking: Booking, appUrl: string, bank: BankDetails | null): Template | null {
  const name = bookingFirstName(booking);
  const link = bookingLink(booking, appUrl);
  const id = booking.bookingNumber;
  const slot = formatBookingSlot(booking.date, booking.time);

  const build = (subject: string, heading: string, html: string, text: string): Template => ({
    subject: `${subject} · ${id}`,
    html: layout({ preheader: subject, heading, body: html + `<p style="margin:0">${button(link, "View your booking")}</p>` }),
    text: `Hi ${name},\n\n${text}\n\n${link}`,
  });

  switch (booking.status) {
    case "confirmed":
      return build(
        "Your booking is confirmed",
        "Your booking is confirmed",
        p(`Hi ${esc(name)}, good news — we'll see you on <strong>${esc(slot)}</strong>. To secure it, please transfer the total below <strong>before your booking date</strong>.`) +
          adminNoteBlock(booking) +
          bookingSummary(booking) +
          (bank ? bookingTransferBlock(booking, bank) : "") +
          p(`<span style="color:#7c7c7c;font-size:13px">If we haven't received your payment by the end of the day after your booking date, the booking is cancelled automatically.</span>`),
        `Good news — we'll see you on ${slot}. To secure it, please pay the total before your booking date.\n\n${adminNoteText(booking)}${bookingSummaryText(booking)}\n\n${bank ? `${bookingTransferText(booking, bank)}\n\n` : ""}If we haven't received your payment by the end of the day after your booking date, the booking is cancelled automatically.`,
      );

    case "rescheduled": {
      const proposed = booking.proposed ?? { date: booking.date, time: booking.time };
      const newSlot = formatBookingSlot(proposed.date, proposed.time);
      return build(
        "We've proposed a new date for your booking",
        "Can we change the date?",
        p(`Hi ${esc(name)}, unfortunately we can't make <strong>${esc(slot)}</strong>. Could we do <strong>${esc(newSlot)}</strong> instead?`) +
          adminNoteBlock(booking) +
          bookingSummary(booking, proposed) +
          p(`Please <strong>accept or decline the new date</strong> using the button below.${booking.paymentStatus === "paid" ? " You've already paid, so there's nothing more to pay." : " Once you accept, you can pay any time before the new date."} If you decline, the booking will be cancelled.`),
        `Unfortunately we can't make ${slot}. Could we do ${newSlot} instead?\n\n${adminNoteText(booking)}${bookingSummaryText(booking, proposed)}\n\nPlease accept or decline the new date here. If you decline, the booking will be cancelled.`,
      );
    }

    case "declined":
      return build(
        "We can't take your booking",
        "We can't take this booking",
        p(`Hi ${esc(name)}, we're sorry — we can't take your booking for <strong>${esc(booking.service.title)}</strong> on ${esc(slot)}.`) +
          adminNoteBlock(booking) +
          p("You haven't been charged. You're welcome to book another date."),
        `We're sorry — we can't take your booking for ${booking.service.title} on ${slot}.\n\n${adminNoteText(booking)}You haven't been charged. You're welcome to book another date.`,
      );

    case "paid":
      return build(
        "Payment received for your booking",
        "Payment received",
        p(`Hi ${esc(name)}, we've received your payment. You're all set for <strong>${esc(slot)}</strong>.`) + bookingSummary(booking),
        `We've received your payment. You're all set for ${slot}.\n\n${bookingSummaryText(booking)}`,
      );

    case "completed":
      return build(
        "Thanks for choosing us",
        "Service completed",
        p(`Hi ${esc(name)}, your <strong>${esc(booking.service.title)}</strong> booking is complete. Thank you for choosing ${BRAND}!`),
        `Your ${booking.service.title} booking is complete. Thank you for choosing ${BRAND}!`,
      );

    case "cancelled": {
      const why =
        booking.cancelReason === "expired"
          ? "We didn't receive your payment before the booking date passed, so it was cancelled automatically."
          : booking.cancelReason === "declined_reschedule"
            ? "This is because you declined the new date we proposed."
            : "We're sorry we had to cancel it.";
      const refund = booking.paymentStatus === "paid" ? " As you'd already paid, we'll refund you. Reply to this email if you have any questions." : "";
      return build(
        "Your booking was cancelled",
        "Booking cancelled",
        p(`Hi ${esc(name)}, your booking for <strong>${esc(booking.service.title)}</strong> on ${esc(slot)} was cancelled. ${esc(why)}${esc(refund)}`) +
          adminNoteBlock(booking) +
          p("You're welcome to book again any time."),
        `Your booking for ${booking.service.title} on ${slot} was cancelled. ${why}${refund}

${adminNoteText(booking)}You're welcome to book again any time.`,
      );
    }

    default:
      return null;
  }
}
