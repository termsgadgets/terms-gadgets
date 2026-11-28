'use server';

import { sendError, type ActionError } from "@/lib/actions";
import { verifyUser } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { bankDetailsSchema, deliverySettingsSchema, freeShippingThresholdSchema, parseBody } from "@/lib/validation";
import StoreSettings from "@/models/StoreSettings";
import { updateTag } from "next/cache";

/**
 * Admin: save the store settings.
 * Form fields: `standardPrice`, `standardMinDays`, `standardMaxDays`, and the
 * same for `express` (delivery window in business days, 0 = same day),
 * `freeShippingThreshold` (empty = no free delivery), and `bankName`, `accountNumber`, `accountName` (bank transfer;
 * all three or none).
 * New orders use these straight away; existing orders keep what they were charged.
 * Error `path`s: "standard" | "express" | "freeShippingThreshold" | "bankName" | "accountNumber" | "accountName".
 */
export async function updateStoreSettingsAction(
  prevState: unknown,
  formData: FormData,
): Promise<{ success: true } | ActionError> {
  const session = await verifyUser(true);
  if (session?.role !== "admin") return sendError("You don't have permission to change store settings.");

  const text = (key: string) => String(formData.get(key) ?? "");

  const option = (id: string) => ({
    price: text(`${id}Price`),
    minDays: text(`${id}MinDays`),
    maxDays: text(`${id}MaxDays`),
  });
  const delivery = parseBody(deliverySettingsSchema, { standard: option("standard"), express: option("express") });
  if (delivery && "error" in delivery) return delivery;

  const threshold = parseBody(freeShippingThresholdSchema, text("freeShippingThreshold"));
  if (threshold && typeof threshold === "object") return { ...threshold, path: "freeShippingThreshold" };

  const bank = parseBody(bankDetailsSchema, {
    bankName: text("bankName"),
    // People often type account numbers with spaces.
    accountNumber: text("accountNumber").replace(/\s+/g, ""),
    accountName: text("accountName"),
  });
  if (bank && "error" in bank) return bank;

  try {
    await connectDB();
    // $set replaces each delivery option whole, so the old free-text `eta` goes too.
    await StoreSettings.updateOne(
      { key: "store" },
      // A null threshold is saved as null (= turned off), not removed (= default).
      bank
        ? { $set: { delivery, freeShippingThreshold: threshold, bank } }
        : { $set: { delivery, freeShippingThreshold: threshold }, $unset: { bank: 1 } },
      { upsert: true, runValidators: true },
    );
    // Checkout, order pricing and the confirmation email read the "settings" tag.
    updateTag("settings");
    return { success: true };
  } catch (error) {
    console.error("updateStoreSettingsAction failed:", error);
    return sendError("The settings couldn't be saved. Please try again.");
  }
}
