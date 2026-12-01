import mongoose, { models, Schema } from "mongoose";

const orderItemSchema = new Schema({
  product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  variant: { type: Schema.Types.ObjectId },
  // Snapshot of the product at purchase time, so later edits don't change past orders.
  title: { type: String, required: true },
  variantLabel: { type: String },
  mediaUrl: { type: String },
  unitPrice: { type: Number, required: true, min: 0 },
  quantity: { type: Number, required: true, min: 1 },
}, { _id: false });

// Older orders were saved with firstName/lastName/address1/address2/postalCode/country;
// lib/order.ts converts those when reading. `strict: false` keeps them intact on save.
// Pickup orders only have the name and phone; the address fields stay empty.
const shippingAddressSchema = new Schema({
  name: { type: String, required: true },
  address: { type: String, default: "" },
  city: { type: String, default: "" },
  region: { type: String, default: "" },
  phone: { type: String, required: true },
}, { _id: false, strict: false });

// The shop's pickup details at the time of the order, so later edits don't change it.
const pickupLocationSchema = new Schema({
  address: { type: String, required: true },
  phone: { type: String, required: true },
  email: { type: String },
  hours: { type: String },
}, { _id: false });

const orderSchema = new Schema({
  orderNumber: { type: String, required: true, unique: true },
  user: { type: Schema.Types.ObjectId, ref: "User" },
  email: { type: String, required: true, lowercase: true, trim: true },
  items: { type: [orderItemSchema], required: true },
  // Orders from before store pickup existed have no value and count as delivery.
  fulfillment: { type: String, enum: ["delivery", "pickup"], default: "delivery" },
  shippingAddress: { type: shippingAddressSchema, required: true },
  pickupLocation: { type: pickupLocationSchema, default: undefined },
  shippingMethod: {
    id: { type: String, enum: ["standard", "express", "pickup"], required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
  },
  subtotal: { type: Number, required: true },
  shippingFee: { type: Number, required: true },
  tax: { type: Number, required: true },
  total: { type: Number, required: true },
  status: {
    type: String,
    enum: ["pending", "paid", "processing", "shipped", "delivered", "cancelled"],
    default: "pending",
  },
  paymentStatus: { type: String, enum: ["unpaid", "paid", "failed", "refunded"], default: "unpaid" },
  // True once stock has been taken for this order (on "paid"); used to restock on cancel.
  inventoryDeducted: { type: Boolean, default: false },
}, { timestamps: true });

// Admin order list (newest first, optionally by status) and a customer's order history.
orderSchema.index({ createdAt: -1, _id: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ user: 1, createdAt: -1 });

// Dev only: rebuild after schema edits (see models/Product.ts).
if (process.env.NODE_ENV !== "production" && models.Order) mongoose.deleteModel("Order");

const Order = models.Order || mongoose.model("Order", orderSchema);
export default Order;
