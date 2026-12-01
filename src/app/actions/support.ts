'use server';

import { sendError, type ActionError } from "@/lib/actions";
import { getAppUrl } from "@/lib/app-url";
import { verifyUser } from "@/lib/auth";
import { SUPPORT_LIMITS, SUPPORT_STATUSES } from "@/lib/constants";
import { sendEmail } from "@/lib/email";
import { supportReplyEmail } from "@/lib/email/templates";
import { connectDB } from "@/lib/mongodb";
import { notifySupportActivity } from "@/lib/notifications";
import { toTicket, toTicketSummary } from "@/lib/support";
import type { DBSupportTicket, DBUser, SupportTicket, SupportTicketStatus, SupportTicketSummary } from "@/lib/types";
import { createTicketSchema, parseBody, ticketMessageSchema, type CreateTicketInput } from "@/lib/validation";
import Order from "@/models/Order";
import SupportTicketModel from "@/models/SupportTicket";
import User from "@/models/User";
import { isValidObjectId } from "mongoose";
import { randomBytes } from "node:crypto";
import { updateTag } from "next/cache";
import { after } from "next/server";

const SIGN_IN = "Please sign in to contact support.";
const NOT_FOUND = "This support ticket couldn't be found.";
const NO_ACCESS = "You don't have permission to do that.";

function generateTicketNumber() {
  const date = new Date().toISOString().slice(2, 10).replace(/-/g, ""); // YYMMDD
  return `SUP-${date}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

async function currentUser() {
  const session = await verifyUser(true);
  if (!session) return null;
  await connectDB();
  const user = await User.findById(session.userId).select("name email role isActive").lean<DBUser>();
  return user && user.isActive !== false ? user : null;
}

const ticketInfo = (t: DBSupportTicket) => ({
  id: t._id.toString(),
  ticketNumber: t.ticketNumber,
  subject: t.subject,
  customerName: t.customerName,
  customerEmail: t.customerEmail,
  ...(t.orderNumber && { orderNumber: t.orderNumber }),
});

/* ─────────────────────────────── Customer ─────────────────────────────── */

/** The signed-in customer's tickets, newest activity first. */
export async function getMyTicketsAction(): Promise<SupportTicketSummary[] | ActionError> {
  const session = await verifyUser(true);
  if (!session) return sendError(SIGN_IN, "auth");

  try {
    await connectDB();
    const docs = await SupportTicketModel.find({ user: session.userId })
      .sort({ lastMessageAt: -1 })
      .limit(50)
      .lean<DBSupportTicket[]>();
    return docs.map((d) => toTicketSummary(d, "customer"));
  } catch (error) {
    console.error("getMyTicketsAction failed:", error);
    return sendError("Your support requests couldn't be loaded. Please try again.");
  }
}

/** One of the customer's tickets with the full conversation; marks the store's replies as read. */
export async function getMyTicketAction(ticketId: string): Promise<SupportTicket | ActionError> {
  const session = await verifyUser(true);
  if (!session) return sendError(SIGN_IN, "auth");
  if (!isValidObjectId(ticketId)) return sendError(NOT_FOUND);

  try {
    await connectDB();
    const doc = await SupportTicketModel.findOneAndUpdate(
      { _id: ticketId, user: session.userId },
      { $set: { customerUnread: false } },
      { new: true },
    ).lean<DBSupportTicket>();
    if (!doc) return sendError(NOT_FOUND);
    return toTicket(doc, "customer");
  } catch (error) {
    console.error("getMyTicketAction failed:", error);
    return sendError("This conversation couldn't be loaded. Please try again.");
  }
}

/** Opens a ticket with a first message. Admins get a bell/push notification and an email. */
export async function createTicketAction(payload: CreateTicketInput): Promise<SupportTicket | ActionError> {
  const input = parseBody(createTicketSchema, payload);
  if ("error" in input) return input;

  try {
    const user = await currentUser();
    if (!user) return sendError(SIGN_IN, "auth");

    const active = await SupportTicketModel.countDocuments({ user: user._id, status: { $ne: "closed" } });
    if (active >= SUPPORT_LIMITS.activeTicketsPerCustomer) {
      return sendError(
        `You have ${active} open requests. Please continue in one of those, or close one you no longer need.`,
      );
    }

    // A linked order must be one of the customer's own.
    if (input.orderNumber && !(await Order.exists({ orderNumber: input.orderNumber, user: user._id }))) {
      return sendError("That order wasn't found on your account.", "orderNumber");
    }

    const now = new Date();
    const created = await SupportTicketModel.create({
      ticketNumber: generateTicketNumber(),
      user: user._id,
      customerName: user.name,
      customerEmail: user.email,
      subject: input.subject,
      topic: input.topic,
      orderNumber: input.orderNumber,
      status: "open",
      messages: [{ author: "customer", authorName: user.name, body: input.message }],
      lastMessageAt: now,
      adminUnread: true,
      customerUnread: false,
    });

    updateTag("support");
    const doc = created.toObject() as DBSupportTicket;
    const appUrl = await getAppUrl();
    after(() => notifySupportActivity({ ticket: ticketInfo(doc), message: input.message, isNew: true, appUrl }));

    return toTicket(doc, "customer");
  } catch (error) {
    console.error("createTicketAction failed:", error);
    return sendError("Your request couldn't be sent. Please try again.");
  }
}

/** Customer reply. Reopens a closed ticket; admins are notified. */
export async function replyToMyTicketAction(payload: { ticketId: string; message: string }): Promise<SupportTicket | ActionError> {
  const input = parseBody(ticketMessageSchema, payload);
  if ("error" in input) return input;

  try {
    const user = await currentUser();
    if (!user) return sendError(SIGN_IN, "auth");

    const doc = await SupportTicketModel.findOneAndUpdate(
      // The size check keeps a ticket from growing without limit.
      { _id: input.ticketId, user: user._id, [`messages.${SUPPORT_LIMITS.messagesPerTicket - 1}`]: { $exists: false } },
      {
        $push: { messages: { author: "customer", authorName: user.name, body: input.message } },
        $set: { status: "open", lastMessageAt: new Date(), adminUnread: true, customerUnread: false },
      },
      { new: true, runValidators: true },
    ).lean<DBSupportTicket>();

    if (!doc) {
      const exists = await SupportTicketModel.exists({ _id: input.ticketId, user: user._id });
      return sendError(
        exists ? "This conversation is too long to continue. Please open a new request." : NOT_FOUND,
      );
    }

    updateTag("support");
    const appUrl = await getAppUrl();
    after(() => notifySupportActivity({ ticket: ticketInfo(doc), message: input.message, isNew: false, appUrl }));

    return toTicket(doc, "customer");
  } catch (error) {
    console.error("replyToMyTicketAction failed:", error);
    return sendError("Your message couldn't be sent. Please try again.");
  }
}

/** The customer marks their ticket as resolved. */
export async function closeMyTicketAction(ticketId: string): Promise<SupportTicket | ActionError> {
  const session = await verifyUser(true);
  if (!session) return sendError(SIGN_IN, "auth");
  if (!isValidObjectId(ticketId)) return sendError(NOT_FOUND);

  try {
    await connectDB();
    const doc = await SupportTicketModel.findOneAndUpdate(
      { _id: ticketId, user: session.userId },
      { $set: { status: "closed", adminUnread: false } },
      { new: true },
    ).lean<DBSupportTicket>();
    if (!doc) return sendError(NOT_FOUND);
    updateTag("support");
    return toTicket(doc, "customer");
  } catch (error) {
    console.error("closeMyTicketAction failed:", error);
    return sendError("The request couldn't be closed. Please try again.");
  }
}

/* ──────────────────────────────── Admin ──────────────────────────────── */

async function requireAdmin() {
  const user = await currentUser();
  return user?.role === "admin" ? user : null;
}

/**
 * Admin reply. Sets the ticket to "answered" (or "closed" with `close`) and
 * emails the customer a link to the conversation.
 */
export async function replyAsAdminAction(payload: {
  ticketId: string;
  message: string;
  close?: boolean;
}): Promise<{ success: true } | ActionError> {
  const input = parseBody(ticketMessageSchema, payload);
  if ("error" in input) return input;

  try {
    const admin = await requireAdmin();
    if (!admin) return sendError(NO_ACCESS);

    const status: SupportTicketStatus = payload.close ? "closed" : "answered";
    const doc = await SupportTicketModel.findOneAndUpdate(
      { _id: input.ticketId, [`messages.${SUPPORT_LIMITS.messagesPerTicket - 1}`]: { $exists: false } },
      {
        $push: { messages: { author: "admin", authorName: admin.name, body: input.message } },
        $set: { status, lastMessageAt: new Date(), adminUnread: false, customerUnread: true },
      },
      { new: true, runValidators: true },
    ).lean<DBSupportTicket>();

    if (!doc) {
      const exists = await SupportTicketModel.exists({ _id: input.ticketId });
      return sendError(exists ? "This conversation has reached its message limit." : NOT_FOUND);
    }

    updateTag("support");
    const appUrl = await getAppUrl();
    after(() =>
      sendEmail({ to: doc.customerEmail, ...supportReplyEmail(ticketInfo(doc), input.message, appUrl, status === "closed") }),
    );

    return { success: true };
  } catch (error) {
    console.error("replyAsAdminAction failed:", error);
    return sendError("The reply couldn't be sent. Please try again.");
  }
}

/** Admin: close or reopen a ticket without replying (no email is sent). */
export async function setTicketStatusAction(ticketId: string, status: SupportTicketStatus): Promise<{ success: true } | ActionError> {
  if (!isValidObjectId(ticketId) || !SUPPORT_STATUSES.includes(status)) return sendError(NOT_FOUND);

  try {
    const admin = await requireAdmin();
    if (!admin) return sendError(NO_ACCESS);

    const res = await SupportTicketModel.updateOne({ _id: ticketId }, { $set: { status } });
    if (res.matchedCount === 0) return sendError(NOT_FOUND);
    updateTag("support");
    return { success: true };
  } catch (error) {
    console.error("setTicketStatusAction failed:", error);
    return sendError("The ticket couldn't be updated. Please try again.");
  }
}

/** Admin opened the ticket: clears its unread marker. */
export async function markTicketReadAction(ticketId: string): Promise<{ success: true } | ActionError> {
  if (!isValidObjectId(ticketId)) return sendError(NOT_FOUND);

  try {
    const admin = await requireAdmin();
    if (!admin) return sendError(NO_ACCESS);

    const res = await SupportTicketModel.updateOne({ _id: ticketId, adminUnread: true }, { $set: { adminUnread: false } });
    if (res.modifiedCount > 0) updateTag("support");
    return { success: true };
  } catch (error) {
    console.error("markTicketReadAction failed:", error);
    return sendError("Couldn't update the ticket.");
  }
}

/**
 * Admin: the latest state of one ticket, read straight from the database (no
 * cache), so an open conversation can show new customer messages as they arrive.
 */
export async function getAdminTicketAction(ticketId: string): Promise<SupportTicket | ActionError> {
  if (!isValidObjectId(ticketId)) return sendError(NOT_FOUND);

  try {
    const admin = await requireAdmin();
    if (!admin) return sendError(NO_ACCESS);

    const doc = await SupportTicketModel.findById(ticketId).lean<DBSupportTicket>();
    return doc ? toTicket(doc, "admin") : sendError(NOT_FOUND);
  } catch (error) {
    console.error("getAdminTicketAction failed:", error);
    return sendError("Couldn't load the ticket.");
  }
}
