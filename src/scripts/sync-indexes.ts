import { connectDB } from "@/lib/mongodb";
import mongoose from "mongoose";

async function syncAllIndexes() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is missing');
  }

  console.log('Connecting to MongoDB...');
  await connectDB();

  console.log('Syncing indexes across all registered models...');
  // syncIndexes() creates missing indexes AND drops indexes no longer in your schemas
  await mongoose.syncIndexes();
}

syncAllIndexes()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Failed to sync indexes:', err);
    process.exit(1);
  })
  .finally(async () => {
    // Crucial: close the connection so the Vercel build doesn't hang
    await mongoose.disconnect();
  });
