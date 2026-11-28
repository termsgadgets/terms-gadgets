import mongoose, { models, Schema } from "mongoose";

const passwordResetTokenSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  // Only the SHA-256 hash is stored; the raw token lives only in the emailed link.
  tokenHash: { type: String, required: true, unique: true },
  // TTL index: MongoDB deletes the document once this date passes.
  expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });

// Dev only: rebuild after schema edits (see models/Product.ts).
if (process.env.NODE_ENV !== "production" && models.PasswordResetToken) mongoose.deleteModel("PasswordResetToken");

const PasswordResetToken =
  models.PasswordResetToken || mongoose.model("PasswordResetToken", passwordResetTokenSchema);
export default PasswordResetToken;
