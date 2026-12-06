import { seedDefaultServices } from "@/lib/default-services";
import { connectDB } from "@/lib/mongodb";
import { Collection as CollectionType, DBCollection } from "@/lib/types";
import Collection from "@/models/Collection";
import User from "@/models/User";
import { hash } from "@node-rs/argon2";
import mongoose from "mongoose";

async function seedCollections() {
  const collections: Pick<CollectionType, 'label' | 'slug'>[] = [
    { label: "High Performance", slug: 'high-performance' },
    { label: "Everyday Essentials", slug: 'everyday-essentials' },
    { label: "Budget Friendly", slug: 'budget-friendly' },
  ];

  const collectionSlugs = collections.map((c) => c.slug);

  await connectDB();

  const collectionsThatExist = await Collection.find<DBCollection>({ slug: { $in: collectionSlugs } });

  const existingSlugs = new Set(collectionsThatExist.map((c) => c.slug));
  const collectionsToCreate = collections.filter((c) => !existingSlugs.has(c.slug));

  if (collectionsToCreate.length > 0) {
    await Collection.create(collectionsToCreate);
    console.log(`${collectionsToCreate.length} collections created!`);
  } else {
    console.log('Collections already exist');
  }

}

async function seedAdmin() {
  const name = "Terms Gadgets";
  const email = process.env.ADMIN_ACCOUNT_MAIL;
  const password = process.env.ADMIN_ACCOUNT_PASS;

  if (!email || !password) return;

  await connectDB();

  const accountExist = await User.findOne({ email });
  if (accountExist) return;

  const hashedPassword = await hash(password);

  await User.create({
    name,
    email,
    password: hashedPassword,
    role: 'admin'
  });

  console.log(`Admin created: ${name}`);
}

async function seedServices() {
  const created = await seedDefaultServices();
  console.log(created ? `${created} default services created!` : "Default services already added");
}

async function seedAll() {
  await Promise.all([seedAdmin(), seedCollections(), seedServices()]);
}

seedAll()
  .catch((error) => {
    console.error('Error performing seeding:', error);
    process.exit(1);
  })
  .finally(async () => {
    // Crucial: close the connection so the Vercel build doesn't hang
    await mongoose.disconnect();
  });
