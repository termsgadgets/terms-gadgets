import { ADMIN_NOTIFICATION_TYPES } from "@/lib/constants";
import mongoose, { models, Schema } from "mongoose";

/** Admin bell notifications (orders, stock, support). Shared by all admins; read state is per admin. */
const adminNotificationSchema = new Schema(
  {
    type: { type: String, enum: ADMIN_NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    /** Admin page to open, e.g. "/admin/orders?status=pending". */
    url: { type: String, required: true },
    /** Admins who have read it. */
    readBy: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
  },
  { timestamps: true },
);

// Newest-first listing uses this index too. Old notifications clean themselves up after 90 days.
adminNotificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

// Dev only: rebuild after schema edits (see models/Product.ts).
if (process.env.NODE_ENV !== "production" && models.AdminNotification) mongoose.deleteModel("AdminNotification");

const AdminNotification = models.AdminNotification || mongoose.model("AdminNotification", adminNotificationSchema);
export default AdminNotification;
