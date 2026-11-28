import mongoose, { models, Schema } from "mongoose";

const addressSchema = new Schema({
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  address: { type: String, required: true, trim: true },
  city: { type: String, required: true, trim: true },
  region: { type: String, required: true, trim: true },
  isDefault: { type: Boolean, default: false },
});

const UserSchema = new Schema({
  name: { type: String, required: true, trim: true },
  // Unique + lowercase so registration can't create duplicate accounts by changing case.
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  isActive: { type: Boolean, default: true },
  role: { type: String, enum: ['admin', 'customer'], default: 'customer' },
  // Address book (capped at 10 in the account actions).
  addresses: { type: [addressSchema], default: [] },
  // Saved product ids, most recently added last (capped at 100 in the account actions).
  wishlist: { type: [{ type: Schema.Types.ObjectId, ref: 'Product' }], default: [] },
}, { timestamps: true });

// Dev only: rebuild after schema edits (see models/Product.ts).
if (process.env.NODE_ENV !== "production" && models.User) mongoose.deleteModel("User");

const User = models.User || mongoose.model('User', UserSchema);
export default User;
