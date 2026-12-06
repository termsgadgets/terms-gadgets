import mongoose, { models, Schema } from "mongoose";

const deliveryOptionSchema = new Schema(
  {
    price: { type: Number, required: true, min: 0 },
    // Delivery window in business days (0 = same day).
    minDays: { type: Number, min: 0 },
    maxDays: { type: Number, min: 0 },
    // Free-text timeline from before the range pickers; read as a fallback only.
    eta: { type: String, trim: true },
  },
  { _id: false },
);

/** Store-wide settings managed by admins. A single document with `key: "store"`. */
const storeSettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "store" },
    delivery: {
      standard: { type: deliveryOptionSchema },
      express: { type: deliveryOptionSchema },
    },
    // Free standard delivery from this subtotal. Missing = default; null = turned off.
    freeShippingThreshold: { type: Number, min: 0 },
    // Account customers pay into by bank transfer. Unset until an admin adds it.
    bank: {
      type: new Schema(
        {
          bankName: { type: String, required: true, trim: true },
          accountNumber: { type: String, required: true, trim: true },
          accountName: { type: String, required: true, trim: true },
        },
        { _id: false },
      ),
      default: undefined,
    },
    // Where customers collect "store pickup" orders. Unset = pickup isn't offered.
    pickup: {
      type: new Schema(
        {
          address: { type: String, required: true, trim: true },
          phone: { type: String, required: true, trim: true },
          email: { type: String, trim: true },
          hours: { type: String, trim: true },
        },
        { _id: false },
      ),
      default: undefined,
    },
    // Days customers can't book services ("YYYY-MM-DD", Lagos time).
    blockedDates: { type: [String], default: [] },
    // Set once the default services have been added (lib/default-services.ts), so they are never re-added.
    defaultServicesSeeded: { type: Boolean },
  },
  { timestamps: true },
);

// Dev only: rebuild after schema edits (see models/Product.ts).
if (process.env.NODE_ENV !== "production" && models.StoreSettings) mongoose.deleteModel("StoreSettings");

const StoreSettings = models.StoreSettings || mongoose.model("StoreSettings", storeSettingsSchema);
export default StoreSettings;
