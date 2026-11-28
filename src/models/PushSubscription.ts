import mongoose, { models, Schema } from "mongoose";

/** A browser/device an admin turned push notifications on for. */
const pushSubscriptionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
  },
  { timestamps: true },
);

// Dev only: rebuild after schema edits (see models/Product.ts).
if (process.env.NODE_ENV !== "production" && models.PushSubscription) mongoose.deleteModel("PushSubscription");

const PushSubscription = models.PushSubscription || mongoose.model("PushSubscription", pushSubscriptionSchema);
export default PushSubscription;
