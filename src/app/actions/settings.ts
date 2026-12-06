'use server';

import { sendError, type ActionError } from "@/lib/actions";
import { verifyUser } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { lagosToday } from "@/lib/booking-dates";
import { bankDetailsSchema, blockedDatesSchema, deliverySettingsSchema, freeShippingThresholdSchema, parseBody, pickupLocationSchema } from "@/lib/validation";
import StoreSettings from "@/models/StoreSettings";
import { updateTag } from "next/cache";

/**
 * Admin: save the store settings.
 * Form fields: `standardPrice`, `standardMinDays`, `standardMaxDays`, and the
 * same for `express` (delivery window in business days, 0 = same day),
 * `freeShippingThreshold` (empty = no free delivery), and `bankName`, `accountNumber`, `accountName` (bank transfer;
 * all three or none), and `pickupAddress`, `pickupPhone`, `pickupEmail`, `pickupHours` (store pickup;
 * all empty = pickup not offered), and `blockedDates` (one entry per day customers can't book services).
 * New orders use these straight away; existing orders keep what they were charged.
 * Error `path`s: "standard" | "express" | "freeShippingThreshold" | "bankName" | "accountNumber" | "accountName" | "pickupAddress" | "pickupPhone" | "pickupEmail".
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

  const pickup = parseBody(pickupLocationSchema, {
    address: text("pickupAddress"),
    phone: text("pickupPhone"),
    email: text("pickupEmail"),
    hours: text("pickupHours"),
  });
  if (pickup && "error" in pickup) return pickup;

  // Past days don't matter any more, so they're dropped.
  const today = lagosToday();
  const blockedDates = parseBody(
    blockedDatesSchema,
    formData.getAll("blockedDates").map(String).filter((d) => d >= today),
  );
  if ("error" in blockedDates) return { ...blockedDates, path: "blockedDates" };

  try {
    await connectDB();
    // $set replaces each delivery option whole, so the old free-text `eta` goes too.
    // A null threshold is saved as null (= turned off), not removed (= default).
    const $set: Record<string, unknown> = { delivery, freeShippingThreshold: threshold, blockedDates };
    const $unset: Record<string, 1> = {};
    if (bank) $set.bank = bank;
    else $unset.bank = 1;
    if (pickup) $set.pickup = pickup;
    else $unset.pickup = 1;

    await StoreSettings.updateOne(
      { key: "store" },
      Object.keys($unset).length ? { $set, $unset } : { $set },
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
