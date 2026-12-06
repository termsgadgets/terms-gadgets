import { SERVICE_MODES, SERVICE_STATUSES } from "@/lib/constants";
import type { DBService } from "@/lib/types";
import mongoose, { models, Schema } from "mongoose";

/** A service customers can book (repairs, setup, …). Managed in Admin → Services. */
const serviceSchema = new Schema<DBService>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "", maxlength: 2_000 },
    price: { type: Number, required: true, min: 0 },
    // "From ₦X": the final price is agreed when the booking is accepted.
    priceFrom: { type: Boolean, default: false },
    duration: { type: String, trim: true },
    mediaUrl: { type: String },
    modes: { type: [{ type: String, enum: SERVICE_MODES }], default: ["office"] },
    status: { type: String, enum: SERVICE_STATUSES, default: "active" },
  },
  { timestamps: true },
);

// Storefront (active, oldest first) and admin list.
serviceSchema.index({ status: 1, createdAt: 1 });

// Dev only: rebuild after schema edits (see models/Product.ts).
if (process.env.NODE_ENV !== "production" && models.Service) mongoose.deleteModel("Service");

const Service = models.Service || mongoose.model("Service", serviceSchema);
export default Service;
