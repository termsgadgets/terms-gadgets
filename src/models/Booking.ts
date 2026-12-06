import { BOOKING_STATUSES, SERVICE_MODES } from "@/lib/constants";
import mongoose, { models, Schema } from "mongoose";

const slotFields = {
  date: { type: String, required: true },
  time: { type: String, required: true },
};

/** A customer's service booking (see `BookingStatus` in lib/types.ts for the lifecycle). */
const bookingSchema = new Schema(
  {
    bookingNumber: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: "User" },
    email: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    // Snapshot of the service when it was booked, so later edits don't change past bookings.
    service: {
      id: { type: Schema.Types.ObjectId, ref: "Service", required: true },
      title: { type: String, required: true },
      price: { type: Number, required: true },
      priceFrom: { type: Boolean, default: false },
      duration: { type: String },
    },
    mode: { type: String, enum: SERVICE_MODES, required: true },
    address: {
      type: new Schema({ address: String, city: String, region: String }, { _id: false }),
      default: undefined,
    },
    officeLocation: {
      type: new Schema({ address: String, phone: String, email: String, hours: String }, { _id: false }),
      default: undefined,
    },
    ...slotFields,
    scheduledAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    notes: { type: String, maxlength: 1_000 },
    proposed: { type: new Schema(slotFields, { _id: false }), default: undefined },
    serviceFee: { type: Number, min: 0 },
    homeFee: { type: Number, min: 0 },
    total: { type: Number, min: 0 },
    adminNote: { type: String, maxlength: 1_000 },
    status: { type: String, enum: BOOKING_STATUSES, default: "requested" },
    paymentStatus: { type: String, enum: ["unpaid", "paid"], default: "unpaid" },
    cancelReason: { type: String, enum: ["declined_reschedule", "expired", "admin"] },
  },
  { timestamps: true },
);

// Admin list (newest first, optionally by status), a customer's bookings, and the overdue sweep.
bookingSchema.index({ createdAt: -1, _id: -1 });
bookingSchema.index({ status: 1, createdAt: -1 });
bookingSchema.index({ user: 1, createdAt: -1 });
bookingSchema.index({ paymentStatus: 1, expiresAt: 1 });

// Dev only: rebuild after schema edits (see models/Product.ts).
if (process.env.NODE_ENV !== "production" && models.Booking) mongoose.deleteModel("Booking");

const Booking = models.Booking || mongoose.model("Booking", bookingSchema);
export default Booking;
