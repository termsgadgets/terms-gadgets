import { SUPPORT_STATUSES, SUPPORT_TOPIC_IDS } from "@/lib/constants";
import mongoose, { models, Schema } from "mongoose";

const messageSchema = new Schema(
  {
    author: { type: String, enum: ["customer", "admin"], required: true },
    // Snapshot of the sender's name when the message was sent.
    authorName: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

/** A customer's support conversation with the store (messages are embedded, capped in the actions). */
const supportTicketSchema = new Schema(
  {
    ticketNumber: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // Snapshot for the admin list and emails (the account can change later).
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, required: true, trim: true, lowercase: true },
    subject: { type: String, required: true, trim: true },
    topic: { type: String, enum: SUPPORT_TOPIC_IDS, required: true },
    orderNumber: { type: String, trim: true },
    status: { type: String, enum: SUPPORT_STATUSES, default: "open" },
    messages: { type: [messageSchema], default: [] },
    lastMessageAt: { type: Date, required: true },
    // Unread flags for each side; cleared when that side opens the ticket.
    adminUnread: { type: Boolean, default: true },
    customerUnread: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Customer's list, and the admin list (optionally by status), newest activity first.
supportTicketSchema.index({ user: 1, lastMessageAt: -1 });
supportTicketSchema.index({ status: 1, lastMessageAt: -1 });
supportTicketSchema.index({ lastMessageAt: -1 });

// Dev only: rebuild after schema edits (see models/Product.ts).
if (process.env.NODE_ENV !== "production" && models.SupportTicket) mongoose.deleteModel("SupportTicket");

const SupportTicket = models.SupportTicket || mongoose.model("SupportTicket", supportTicketSchema);
export default SupportTicket;
