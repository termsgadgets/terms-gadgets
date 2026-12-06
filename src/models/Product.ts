import { PRODUCT_CATEGORY_IDS, PRODUCT_STATUSES } from "@/lib/constants";
import { DBProduct } from "@/lib/types";
import mongoose, { models, Schema } from "mongoose";

const collectionSchema = new Schema({
  label: { type: String, required: true },
  slug: { type: String, required: true },
});

const variantSchema = new Schema({
  price: { type: Number },
  mediaUrl: { type: String, required: true },
  label: { type: String, required: true, trim: true },
})

const productSchema = new Schema<DBProduct>({
  title: { type: String, required: true },
  // Sanitized HTML from the admin rich-text editor (tags count towards the limit).
  description: { type: String, maxlength: 20_000, default: "" },
  // Required for active/inactive products; drafts may leave them out
  // (checked in the product actions, see draftProductSchema).
  price: { type: Number },
  category: { type: String, enum: PRODUCT_CATEGORY_IDS },
  inventory: { type: Number },
  collections: [collectionSchema],
  // Product photos not tied to an option (gallery). The first one is the cover.
  images: { type: [String], default: [] },
  variants: [variantSchema],
  status: { type: String, enum: PRODUCT_STATUSES, default: 'draft' }
}, { timestamps: true });

productSchema.index({ createdAt: -1, _id: 1 });
productSchema.index({ status: 1, createdAt: -1, _id: 1 });
productSchema.index({ status: 1, category: 1, createdAt: -1, _id: 1 });
productSchema.index({ status: 1, 'collections.slug': 1, createdAt: -1, _id: 1 });
productSchema.index({ category: 1, createdAt: -1, _id: 1 });
productSchema.index({ 'collections.slug': 1, createdAt: -1, _id: 1 });
productSchema.index({ status: 1, category: 1, 'collections.slug': 1, createdAt: -1, _id: 1 });
// Storefront price sorting (price-asc scans forward, price-desc scans backward).
productSchema.index({ status: 1, price: 1, _id: 1 });

// In development the dev server keeps mongoose's model cache across file reloads, so
// a schema change (e.g. a new field) would be ignored and its values silently
// dropped on save. Rebuild the model from the current schema instead.
if (process.env.NODE_ENV !== "production" && models.Product) mongoose.deleteModel("Product");

const Product = models.Product || mongoose.model('Product', productSchema);
export default Product;
