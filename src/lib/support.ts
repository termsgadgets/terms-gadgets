import "server-only";
import { cacheTag } from "next/cache";
import { isValidObjectId } from "mongoose";
import { verifyUser } from "./auth";
import { connectDB } from "./mongodb";
import type { DBSupportTicket, SupportTicket, SupportTicketStatus, SupportTicketSummary } from "./types";
import SupportTicketModel from "@/models/SupportTicket";

const PREVIEW_LENGTH = 140;

/**
 * Maps a ticket for one side of the conversation: `viewer` decides which unread
 * flag is reported. Summaries (lists) leave the messages out.
 */
export function toTicketSummary(t: DBSupportTicket, viewer: "customer" | "admin"): SupportTicketSummary {
  const last = t.messages[t.messages.length - 1];
  return {
    id: t._id.toString(),
    ticketNumber: t.ticketNumber,
    subject: t.subject,
    topic: t.topic,
    ...(t.orderNumber && { orderNumber: t.orderNumber }),
    status: t.status,
    customerName: t.customerName,
    customerEmail: t.customerEmail,
    messageCount: t.messages.length,
    lastMessagePreview: last ? last.body.slice(0, PREVIEW_LENGTH) : "",
    lastMessageAuthor: last?.author ?? "customer",
    lastMessageAt: t.lastMessageAt,
    unread: viewer === "admin" ? !!t.adminUnread : !!t.customerUnread,
    createdAt: t.createdAt,
  };
}

export function toTicket(t: DBSupportTicket, viewer: "customer" | "admin"): SupportTicket {
  return {
    ...toTicketSummary(t, viewer),
    messages: t.messages.map((m) => ({
      id: m._id.toString(),
      author: m.author,
      authorName: m.authorName,
      body: m.body,
      createdAt: m.createdAt,
    })),
  };
}

export type AdminTicketsPage = {
  rows: SupportTicketSummary[];
  total: number;
  counts: Partial<Record<SupportTicketStatus, number>>;
  /** Tickets with customer messages no admin has opened yet. */
  unread: number;
};

/** Admin: tickets, newest activity first, optionally by status, page-numbered. */
export async function getAdminTickets({
  page,
  pageSize,
  status,
}: {
  page: number;
  pageSize: number;
  status?: SupportTicketStatus;
}): Promise<AdminTicketsPage | null> {
  'use cache: private';
  cacheTag('support');

  const session = await verifyUser(true);
  if (!session || session.role !== 'admin') return null;

  await connectDB();
  const filter = status ? { status } : {};

  const [docs, total, grouped, unread] = await Promise.all([
    SupportTicketModel.find(filter)
      .sort({ lastMessageAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      // Only the last message is needed for the list.
      .select({ messages: { $slice: -1 } })
      .lean<DBSupportTicket[]>(),
    SupportTicketModel.countDocuments(filter),
    SupportTicketModel.aggregate<{ _id: SupportTicketStatus; n: number }>([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    SupportTicketModel.countDocuments({ adminUnread: true, status: { $ne: 'closed' } }),
  ]);

  // $slice trims the array, so take the real message count separately.
  const counts = await SupportTicketModel.aggregate<{ _id: unknown; n: number }>([
    { $match: { _id: { $in: docs.map((d) => d._id) } } },
    { $project: { n: { $size: '$messages' } } },
  ]);
  const messageCounts = new Map(counts.map((c) => [String(c._id), c.n]));

  return {
    rows: docs.map((d) => ({ ...toTicketSummary(d, 'admin'), messageCount: messageCounts.get(d._id.toString()) ?? 0 })),
    total,
    counts: Object.fromEntries(grouped.map((g) => [g._id, g.n])),
    unread,
  };
}

/** Admin: one ticket with its full conversation, or null if missing / not an admin. */
export async function getAdminTicket(id: string): Promise<SupportTicket | null> {
  'use cache: private';
  cacheTag('support');

  const session = await verifyUser(true);
  if (!session || session.role !== 'admin' || !isValidObjectId(id)) return null;

  await connectDB();
  const doc = await SupportTicketModel.findById(id).lean<DBSupportTicket>();
  return doc ? toTicket(doc, 'admin') : null;
}
