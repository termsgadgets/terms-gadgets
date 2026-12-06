import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { DEFAULT_DELIVERY_OPTIONS, DEFAULT_FREE_SHIPPING_THRESHOLD, MAX_DELIVERY_DAYS, SHIPPING_METHOD_IDS, SHIPPING_METHOD_NAMES } from "./constants";
import { formatDeliveryEta } from "./utils";
import { connectDB } from "./mongodb";
import type { BankDetails, DeliveryOption, PickupLocation, StoreSettings as StoreSettingsType } from "./types";
import StoreSettings from "@/models/StoreSettings";

type DBStoreSettings = {
  delivery?: Partial<Record<DeliveryOption["id"], { price: number; minDays?: number; maxDays?: number; eta?: string }>>;
  bank?: BankDetails | null;
  freeShippingThreshold?: number | null;
  pickup?: PickupLocation | null;
  blockedDates?: string[];
};

/** "4–6 business days" → {4, 6}; "2 days" → {2, 2}; "same day" → {0, 0}. */
function parseEta(eta?: string) {
  if (!eta) return null;
  if (/same\s*day/i.test(eta) && !/\d/.test(eta)) return { minDays: 0, maxDays: 0 };
  const numbers = eta.match(/\d+/g)?.map(Number).filter((n) => n <= MAX_DELIVERY_DAYS);
  if (!numbers?.length) return null;
  const minDays = Math.min(...numbers);
  return { minDays, maxDays: Math.max(minDays, ...numbers) };
}

/**
 * Store settings (delivery prices and timelines, bank details for transfers), falling back to the defaults
 * in constants.ts for anything an admin hasn't saved yet. Cached until an admin
 * saves the settings (`updateTag("settings")`).
 */
export async function getStoreSettings(): Promise<StoreSettingsType> {
  'use cache';
  cacheTag('settings');
  cacheLife('max');

  let doc: DBStoreSettings | null = null;
  try {
    await connectDB();
    doc = await StoreSettings.findOne({ key: "store" }).lean<DBStoreSettings>();
  } catch (error) {
    // Keep the store usable with the defaults if the settings can't be read.
    console.error("getStoreSettings failed:", error);
  }

  const delivery = SHIPPING_METHOD_IDS.map((id): DeliveryOption => {
    const saved = doc?.delivery?.[id];
    const fallback = DEFAULT_DELIVERY_OPTIONS.find((o) => o.id === id)!;
    if (!saved) return fallback;

    // Settings saved before the range pickers only have free text ("4–6 business days").
    const days =
      saved.minDays != null && saved.maxDays != null
        ? { minDays: saved.minDays, maxDays: saved.maxDays }
        : (parseEta(saved.eta) ?? { minDays: fallback.minDays, maxDays: fallback.maxDays });

    return {
      id,
      name: SHIPPING_METHOD_NAMES[id],
      ...days,
      eta: formatDeliveryEta(days.minDays, days.maxDays),
      price: saved.price,
    };
  });

  const bank = doc?.bank?.accountNumber
    ? { bankName: doc.bank.bankName, accountNumber: doc.bank.accountNumber, accountName: doc.bank.accountName }
    : null;

  // Never saved → the default; saved as null → free delivery turned off.
  const freeShippingThreshold =
    doc?.freeShippingThreshold === undefined ? DEFAULT_FREE_SHIPPING_THRESHOLD : doc.freeShippingThreshold;

  const pickup: PickupLocation | null = doc?.pickup?.address
    ? {
        address: doc.pickup.address,
        phone: doc.pickup.phone,
        ...(doc.pickup.email && { email: doc.pickup.email }),
        ...(doc.pickup.hours && { hours: doc.pickup.hours }),
      }
    : null;

  return { delivery, freeShippingThreshold, bank, pickup, blockedDates: [...(doc?.blockedDates ?? [])].sort() };
}
