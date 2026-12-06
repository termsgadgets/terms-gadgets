'use server';

import { sendError, type ActionError } from "@/lib/actions";
import { verifyUser } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { isStorageUrl } from "@/lib/storage";
import { deleteUnusedImages } from "@/lib/storage/cleanup";
import { parseBody, serviceSchema, type ServiceInput } from "@/lib/validation";
import Service from "@/models/Service";
import { isValidObjectId } from "mongoose";
import { updateTag } from "next/cache";
import { after } from "next/server";

async function requireAdmin() {
  const session = await verifyUser(true);
  return session?.role === "admin" ? session : null;
}

/**
 * Form fields: `title`, `description`, `price`, `priceFrom` ("on" = "From ₦X"),
 * `duration`, `mediaUrl` (optional uploaded image), `modes` (one entry per
 * ticked place: "home", "office"), `status` ("active" | "hidden").
 */
function readServiceForm(formData: FormData): ServiceInput | ActionError {
  const input = parseBody(serviceSchema, {
    title: String(formData.get("title") ?? ""),
    description: String(formData.get("description") ?? ""),
    price: String(formData.get("price") ?? ""),
    priceFrom: formData.get("priceFrom") === "on",
    duration: String(formData.get("duration") ?? ""),
    mediaUrl: String(formData.get("mediaUrl") ?? ""),
    modes: formData.getAll("modes").map(String),
    status: String(formData.get("status") ?? ""),
  });
  if ("error" in input) return input;
  if (input.mediaUrl && !isStorageUrl(input.mediaUrl)) {
    return sendError("Upload the image again — that file isn't from our storage.", "mediaUrl");
  }
  return input;
}

/** Admin: add a service. */
export async function createServiceAction(
  prevState: unknown,
  formData: FormData,
): Promise<{ success: true; service: { id: string; title: string } } | ActionError> {
  if (!(await requireAdmin())) return sendError("You don't have permission to add services.");

  const input = readServiceForm(formData);
  if ("error" in input) return input;

  try {
    await connectDB();
    const created = await Service.create(input);
    // Storefront services section and the admin list.
    updateTag("services");
    return { success: true, service: { id: created._id.toString(), title: input.title } };
  } catch (error) {
    console.error("createServiceAction failed:", error);
    return sendError("The service couldn't be saved. Please try again.");
  }
}

/** Admin: edit a service (form fields as for create, plus `id`). Existing bookings keep what was booked. */
export async function updateServiceAction(
  prevState: unknown,
  formData: FormData,
): Promise<{ success: true; service: { id: string; title: string } } | ActionError> {
  if (!(await requireAdmin())) return sendError("You don't have permission to edit services.");

  const id = String(formData.get("id") ?? "");
  if (!isValidObjectId(id)) return sendError("Service not found.");

  const input = readServiceForm(formData);
  if ("error" in input) return input;

  try {
    await connectDB();
    const { duration, mediaUrl, ...rest } = input;
    const $unset: Record<string, 1> = {};
    if (!duration) $unset.duration = 1;
    if (!mediaUrl) $unset.mediaUrl = 1;
    const existing = await Service.findById(id).select("mediaUrl").lean<{ mediaUrl?: string }>();
    if (!existing) return sendError("This service no longer exists.");

    const result = await Service.updateOne(
      { _id: id },
      {
        $set: { ...rest, ...(duration && { duration }), ...(mediaUrl && { mediaUrl }) },
        ...(Object.keys($unset).length && { $unset }),
      },
      { runValidators: true },
    );
    if (result.matchedCount === 0) return sendError("This service no longer exists.");

    // A removed or replaced image is deleted from storage.
    if (existing.mediaUrl && existing.mediaUrl !== mediaUrl) {
      const old = existing.mediaUrl;
      after(() => deleteUnusedImages([old]));
    }

    updateTag("services");
    return { success: true, service: { id, title: input.title } };
  } catch (error) {
    console.error("updateServiceAction failed:", error);
    return sendError("The service couldn't be saved. Please try again.");
  }
}

/** Admin: delete a service. Existing bookings keep their copy of it. */
export async function deleteServiceAction(serviceId: string): Promise<{ success: true } | ActionError> {
  if (!(await requireAdmin())) return sendError("You don't have permission to delete services.");
  if (!isValidObjectId(serviceId)) return sendError("Service not found.");

  try {
    await connectDB();
    const deleted = await Service.findByIdAndDelete(serviceId).lean<{ mediaUrl?: string }>();
    if (!deleted) return sendError("Service not found.");
    if (deleted.mediaUrl) after(() => deleteUnusedImages([deleted.mediaUrl]));
    updateTag("services");
    return { success: true };
  } catch (error) {
    console.error("deleteServiceAction failed:", error);
    return sendError("The service couldn't be deleted. Please try again.");
  }
}
