import mongoose, { models, Schema } from "mongoose";

const CollectionSchema = new Schema({
  label: { type: String, required: true, trim: true },
  // Unique: products and storefront filters reference collections by slug.
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  mediaUrl: { type: String }
}, { timestamps: true });

// Dev only: rebuild after schema edits (see models/Product.ts).
if (process.env.NODE_ENV !== "production" && models.Collection) mongoose.deleteModel("Collection");

const Collection = models.Collection || mongoose.model('Collection', CollectionSchema);
export default Collection;
