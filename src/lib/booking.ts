import "server-only";
import { after } from "next/server";
import { getAppUrl } from "./app-url";
import { UNPAID_ACTIVE_BOOKING_STATUSES } from "./constants";
import { sendEmail } from "./email";
import { bookingUpdateEmail } from "./email/templates";
import { connectDB } from "./mongodb";
import { normalizeOrderQuery } from "./order";
import type { Booking, BookingStatus, DBBooking } from "./types";
import BookingModel from "@/models/Booking";

/** Maps a lean booking document to the plain shape sent to the client. */
export function toBooking(doc: DBBooking): Booking {
  return {
    id: doc._id.toString(),
    bookingNumber: doc.bookingNumber,
    userId: doc.user?.toString(),
    email: doc.email,
    name: doc.name,
    phone: doc.phone,
    service: {
      id: doc.service.id.toString(),
      title: doc.service.title,
      price: doc.service.price,
      priceFrom: !!doc.service.priceFrom,
      ...(doc.service.duration && { duration: doc.service.duration }),
    },
    mode: doc.mode,
    ...(doc.address && { address: { address: doc.address.address, city: doc.address.city, region: doc.address.region } }),
    ...(doc.officeLocation && {
      officeLocation: {
        address: doc.officeLocation.address,
        phone: doc.officeLocation.phone,
        ...(doc.officeLocation.email && { email: doc.officeLocation.email }),
        ...(doc.officeLocation.hours && { hours: doc.officeLocation.hours }),
      },
    }),
    date: doc.date,
    time: doc.time,
    ...(doc.notes && { notes: doc.notes }),
    ...(doc.proposed && { proposed: { date: doc.proposed.date, time: doc.proposed.time } }),
    ...(doc.serviceFee != null && { serviceFee: doc.serviceFee }),
    ...(doc.homeFee != null && { homeFee: doc.homeFee }),
    ...(doc.total != null && { total: doc.total }),
    ...(doc.adminNote && { adminNote: doc.adminNote }),
    status: doc.status,
    paymentStatus: doc.paymentStatus,
    ...(doc.cancelReason && { cancelReason: doc.cancelReason }),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * Cancels unpaid bookings whose day has passed (see `bookingExpiresAt`) and
 * emails each customer. Safe to call often and from several places at once:
 * each booking is claimed atomically, so it's only cancelled and emailed once.
 * Runs before booking lists are read, from booking actions, and daily from
 * the cron route.
 */
export async function expireOverdueBookings(): Promise<number> {
  try {
    await connectDB();
    const filter = {
      status: { $in: UNPAID_ACTIVE_BOOKING_STATUSES },
      paymentStatus: "unpaid",
      expiresAt: { $lte: new Date() },
    };
    const overdue = await BookingModel.find(filter).select("_id").limit(100).lean<{ _id: DBBooking["_id"] }[]>();
    if (!overdue.length) return 0;

    const expired: Booking[] = [];
    for (const { _id } of overdue) {
      const doc = await BookingModel.findOneAndUpdate(
        { _id, ...filter },
        { $set: { status: "cancelled", cancelReason: "expired" }, $unset: { proposed: 1 } },
        { new: true },
      ).lean<DBBooking>();
      if (doc) expired.push(toBooking(doc));
    }

    if (expired.length) {
      const appUrl = await getAppUrl();
      after(async () => {
        for (const booking of expired) {
          const email = bookingUpdateEmail(booking, appUrl, null);
          if (email) await sendEmail({ to: booking.email, ...email });
        }
      });
    }
    return expired.length;
  } catch (error) {
    console.error("expireOverdueBookings failed:", error);
    return 0;
  }
}

export type AdminBookingsPage = { rows: Booking[]; total: number; counts: Partial<Record<BookingStatus, number>> };

/**
 * Admin booking list: newest first, optionally by status and booking ID (full
 * or partial), page-numbered. Not cached: overdue bookings are cancelled first,
 * so the list is always current. Call it only after checking the admin session.
 */
export async function getAdminBookings({
  page,
  pageSize,
  status,
  query,
}: {
  page: number;
  pageSize: number;
  status?: BookingStatus;
  query?: string;
}): Promise<AdminBookingsPage> {
  await expireOverdueBookings();
  await connectDB();

  const filter: Record<string, unknown> = status ? { status } : {};
  const q = normalizeOrderQuery(query);
  // Only letters, digits and dashes are left, so nothing needs escaping.
  if (q) filter.bookingNumber = { $regex: q };

  const [docs, total, grouped] = await Promise.all([
    BookingModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean<DBBooking[]>(),
    BookingModel.countDocuments(filter),
    BookingModel.aggregate<{ _id: BookingStatus; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);

  return {
    rows: docs.map(toBooking),
    total,
    counts: Object.fromEntries(grouped.map((g) => [g._id, g.n])),
  };
}
