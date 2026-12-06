import { connectDB } from "./mongodb";
import type { ServiceInput } from "./validation";
import Service from "@/models/Service";
import StoreSettings from "@/models/StoreSettings";

// No "server-only" here: the build's seed script (tsx) uses this too.

/** Created once, the first time the server (or the build's seed script) runs. Admins can edit or delete them after. */
const DEFAULT_SERVICES: Omit<ServiceInput, "duration" | "mediaUrl">[] = [
  {
    title: "Repairs",
    description:
      "Expert repairs for laptops, desktops and mobile phones. We fix cracked screens, worn-out batteries, faulty charging ports, keyboards, overheating, water damage, and slow or misbehaving software.\n\nWe check your device first and tell you the exact cost before any work begins, so there are no surprises.",
    price: 10_000,
    priceFrom: true,
    modes: ["home", "office"],
    status: "active",
  },
  {
    title: "Customization",
    description:
      "Make your laptop truly yours with a premium skin wrap. Pick a colour or finish you love and we'll fit it precisely to your model.\n\nA wrap gives your laptop a fresh new look, protects it from scratches and everyday wear, and peels off cleanly without leaving residue.",
    price: 10_000,
    priceFrom: true,
    modes: ["home", "office"],
    status: "active",
  },
];

const isDuplicateKey = (error: unknown) =>
  !!error && typeof error === "object" && "code" in error && error.code === 11000;

/**
 * Adds the default services the first time it runs, and never again (even if
 * an admin later deletes them). A flag on the store settings is claimed
 * atomically first, so servers starting at the same time can't both add them.
 * Returns how many services were created.
 */
export async function seedDefaultServices(): Promise<number> {
  await connectDB();

  try {
    const claim = await StoreSettings.updateOne(
      { key: "store", defaultServicesSeeded: { $ne: true } },
      { $set: { defaultServicesSeeded: true } },
      { upsert: true },
    );
    if (!claim.modifiedCount && !claim.upsertedCount) return 0;
  } catch (error) {
    // The settings document exists and is already flagged (the upsert hit the unique key).
    if (isDuplicateKey(error)) return 0;
    throw error;
  }

  try {
    // Don't duplicate a service an admin already added by hand.
    const existing = await Service.find({ title: { $in: DEFAULT_SERVICES.map((s) => s.title) } })
      .select("title")
      .lean<{ title: string }[]>();
    const taken = new Set(existing.map((s) => s.title));
    const toCreate = DEFAULT_SERVICES.filter((s) => !taken.has(s.title));
    if (toCreate.length) await Service.create(toCreate);
    return toCreate.length;
  } catch (error) {
    // Let the next start try again.
    await StoreSettings.updateOne({ key: "store" }, { $unset: { defaultServicesSeeded: 1 } }).catch(() => {});
    throw error;
  }
}
