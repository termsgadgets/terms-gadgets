'use server';

import { sendError, type ActionError } from "@/lib/actions";
import { getAppUrl } from "@/lib/app-url";
import { verifyUser } from "@/lib/auth";
import { expireOverdueBookings, toBooking } from "@/lib/booking";
import { availableTimeSlots, bookingExpiresAt, toLagosDate, unavailableReason } from "@/lib/booking-dates";
import { MAX_ACTIVE_BOOKINGS, UNPAID_ACTIVE_BOOKING_STATUSES } from "@/lib/constants";
import { sendEmail } from "@/lib/email";
import { bookingReceivedEmail, bookingUpdateEmail } from "@/lib/email/templates";
import { connectDB } from "@/lib/mongodb";
import { notifyBookingResponse, notifyNewBooking } from "@/lib/notifications";
import { getStoreSettings } from "@/lib/settings";
import type { BankDetails, Booking as BookingType, BookingStatus, DBBooking, DBService } from "@/lib/types";
import {
  acceptBookingSchema,
  bookingNoteSchema,
  createBookingSchema,
  parseBody,
  rescheduleBookingSchema,
  type CreateBookingInput,
} from "@/lib/validation";
import Booking from "@/models/Booking";
import Service from "@/models/Service";
import { isValidObjectId } from "mongoose";
import { refresh } from "next/cache";
import { after } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";

const BOOKING_HISTORY_LIMIT = 50;

function generateBookingNumber() {
  const date = new Date().toISOString().slice(2, 10).replace(/-/g, ""); // YYMMDD
  return `SV-${date}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

/** Emails the customer about their booking's new status (after the response is sent). */
async function emailCustomer(booking: BookingType) {
  const [appUrl, { bank }] = await Promise.all([getAppUrl(), getStoreSettings()]);
  const email = bookingUpdateEmail(booking, appUrl, bank);
  if (email) after(() => sendEmail({ to: booking.email, ...email }));
}

/* ─────────────────────────────── Customer ─────────────────────────────── */

/**
 * Book a service. Nothing is paid now: the admin first confirms the date and
 * the final price, then the customer pays by bank transfer using the booking ID
 * as the reference.
 */
export async function createBookingAction(
  payload: CreateBookingInput,
): Promise<{ bookingId: string; bookingNumber: string } | ActionError> {
  const input = parseBody(createBookingSchema, payload);
  if ("error" in input) return input;

  try {
    const session = await verifyUser(true);
    if (!session) return sendError("Please sign in to book a service.", "auth");

    await connectDB();
    const service = await Service.findOne({ _id: input.serviceId, status: "active" }).lean<DBService>();
    if (!service) return sendError("This service is no longer available.");
    if (!service.modes.includes(input.mode)) {
      return sendError(
        input.mode === "home" ? "This service isn't offered as a home service." : "This service isn't offered at our office.",
        "mode",
      );
    }

    const { pickup, blockedDates } = await getStoreSettings();
    if (input.mode === "office" && !pickup) {
      return sendError("Office visits aren't available right now. Please try again later.", "mode");
    }

    const dateProblem = unavailableReason(input.date, blockedDates);
    if (dateProblem) return sendError(dateProblem, "date");
    if (!availableTimeSlots(input.date).includes(input.time)) {
      return sendError("That time is no longer available. Please pick another.", "time");
    }

    await expireOverdueBookings();
    const open = await Booking.countDocuments({ user: session.userId, status: { $in: [...UNPAID_ACTIVE_BOOKING_STATUSES, "paid"] } });
    if (open >= MAX_ACTIVE_BOOKINGS) {
      return sendError(`You already have ${open} open bookings. Please wait until one is done before booking another.`);
    }

    const created = await Booking.create({
      bookingNumber: generateBookingNumber(),
      user: session.userId,
      email: input.email,
      name: input.name,
      phone: input.phone,
      service: {
        id: service._id,
        title: service.title,
        price: service.price,
        priceFrom: !!service.priceFrom,
        ...(service.duration && { duration: service.duration }),
      },
      mode: input.mode,
      ...(input.mode === "home" ? { address: input.address } : { officeLocation: pickup }),
      date: input.date,
      time: input.time,
      scheduledAt: toLagosDate(input.date, input.time),
      expiresAt: bookingExpiresAt(input.date),
      ...(input.notes && { notes: input.notes }),
    });

    const booking = toBooking(created.toObject() as DBBooking);
    const appUrl = await getAppUrl();
    after(async () => {
      await notifyNewBooking(booking, appUrl);
      await sendEmail({ to: booking.email, ...bookingReceivedEmail(booking, appUrl) });
    });

    return { bookingId: booking.id, bookingNumber: booking.bookingNumber };
  } catch (error) {
    console.error("createBookingAction failed:", error);
    return sendError("We couldn't send your booking. Please try again.");
  }
}

/** The signed-in customer's bookings, newest first, with the bank account to pay confirmed ones into. */
export async function getMyBookingsAction(): Promise<{ bookings: BookingType[]; bank: BankDetails | null } | ActionError> {
  const session = await verifyUser(true);
  if (!session) return sendError("Please sign in to continue.", "auth");

  try {
    await expireOverdueBookings();
    await connectDB();
    const [docs, { bank }] = await Promise.all([
      Booking.find({ user: session.userId }).sort({ createdAt: -1, _id: -1 }).limit(BOOKING_HISTORY_LIMIT).lean<DBBooking[]>(),
      getStoreSettings(),
    ]);
    return { bookings: docs.map(toBooking), bank };
  } catch (error) {
    console.error("getMyBookingsAction failed:", error);
    return sendError("Your bookings couldn't be loaded. Please try again.");
  }
}

/**
 * The customer accepts or declines the new date the admin proposed.
 * Accept: the booking moves to the new date (confirmed, or still paid if they'd paid).
 * Decline: the booking is cancelled. Admins are notified either way.
 */
export async function respondToRescheduleAction(
  bookingId: string,
  approve: boolean,
): Promise<{ success: true; booking: BookingType } | ActionError> {
  const session = await verifyUser(true);
  if (!session) return sendError("Please sign in to continue.", "auth");
  if (!isValidObjectId(bookingId)) return sendError("Booking not found.");

  try {
    await expireOverdueBookings();
    await connectDB();
    const current = await Booking.findOne({ _id: bookingId, user: session.userId }).lean<DBBooking>();
    if (!current) return sendError("Booking not found.");
    if (current.status !== "rescheduled" || !current.proposed) {
      return sendError(
        current.status === "cancelled" ? "This booking has been cancelled." : "This booking no longer needs your answer.",
      );
    }

    const { date, time } = current.proposed;
    if (approve && toLagosDate(date, time) <= new Date()) {
      return sendError("The proposed time has already passed. Please contact us to arrange another date.");
    }

    const update = approve
      ? {
          $set: {
            status: current.paymentStatus === "paid" ? "paid" : "confirmed",
            date,
            time,
            scheduledAt: toLagosDate(date, time),
            expiresAt: bookingExpiresAt(date),
          },
          $unset: { proposed: 1 },
        }
      : { $set: { status: "cancelled", cancelReason: "declined_reschedule" }, $unset: { proposed: 1 } };

    const doc = await Booking.findOneAndUpdate({ _id: current._id, status: "rescheduled" }, update, { new: true }).lean<DBBooking>();
    if (!doc) return sendError("This booking was just updated. Please refresh and try again.");

    const booking = toBooking(doc);
    const appUrl = await getAppUrl();
    after(() => notifyBookingResponse(booking, appUrl, approve));
    // Accepting an unpaid booking sends the payment details; declining confirms the cancellation.
    if (!(approve && booking.status === "paid")) await emailCustomer(booking);

    return { success: true, booking };
  } catch (error) {
    console.error("respondToRescheduleAction failed:", error);
    return sendError("Your answer couldn't be saved. Please try again.");
  }
}

/* ─────────────────────────────── Admin ─────────────────────────────── */

type AdminResult = { success: true; booking: BookingType } | ActionError;

async function requireAdmin() {
  const session = await verifyUser(true);
  return session?.role === "admin" ? session : null;
}

const STATUS_WORDS: Record<BookingStatus, string> = {
  requested: "a new request",
  rescheduled: "waiting for the customer to answer",
  confirmed: "awaiting payment",
  paid: "paid",
  completed: "completed",
  declined: "declined",
  cancelled: "cancelled",
};

/**
 * Moves a booking on, only if it's still in one of the `from` statuses (so two
 * admins can't both act on it), then refreshes the admin page and emails the customer.
 */
async function transition(
  bookingId: string,
  from: readonly BookingStatus[],
  update: (current: DBBooking) => Record<string, unknown> | ActionError,
): Promise<AdminResult> {
  await expireOverdueBookings();
  await connectDB();

  const current = await Booking.findById(bookingId).lean<DBBooking>();
  if (!current) return sendError("Booking not found.");
  if (!from.includes(current.status)) {
    return sendError(`This booking is ${STATUS_WORDS[current.status]}, so that can't be done. Refresh to see its latest state.`);
  }

  const change = update(current);
  if ("error" in change) return change as ActionError;

  const doc = await Booking.findOneAndUpdate({ _id: current._id, status: current.status }, change, {
    new: true,
    runValidators: true,
  }).lean<DBBooking>();
  if (!doc) return sendError("This booking was just updated by someone else. Refresh and try again.");

  const booking = toBooking(doc);
  await emailCustomer(booking);
  refresh();
  return { success: true, booking };
}

/** An update with the admin's note to the customer: saved when given, cleared otherwise. */
function withNote(note: string | undefined, $set: Record<string, unknown>, $unset: Record<string, 1> = {}) {
  if (note) $set.adminNote = note;
  else $unset.adminNote = 1;
  return { $set, ...(Object.keys($unset).length && { $unset }) };
}

/** Admin: accept a new request at the customer's date, with the final price. The customer is sent payment details. */
export async function acceptBookingAction(payload: z.input<typeof acceptBookingSchema>): Promise<AdminResult> {
  if (!(await requireAdmin())) return sendError("You don't have permission to manage bookings.");
  const input = parseBody(acceptBookingSchema, payload);
  if ("error" in input) return input;

  try {
    const { bank } = await getStoreSettings();
    if (!bank) return sendError("Add your bank details in Settings first, so the customer knows where to pay.");

    return await transition(input.bookingId, ["requested"], (current) => {
      const homeFee = current.mode === "home" ? input.homeFee : 0;
      return withNote(input.note, {
        status: "confirmed",
        serviceFee: input.serviceFee,
        homeFee,
        total: input.serviceFee + homeFee,
      });
    });
  } catch (error) {
    console.error("acceptBookingAction failed:", error);
    return sendError("The booking couldn't be updated. Please try again.");
  }
}

/**
 * Admin: propose a different day/time. The customer accepts (booking moves to it)
 * or declines (booking is cancelled). Unpaid bookings get their price set here too.
 */
export async function rescheduleBookingAction(payload: z.input<typeof rescheduleBookingSchema>): Promise<AdminResult> {
  if (!(await requireAdmin())) return sendError("You don't have permission to manage bookings.");
  const input = parseBody(rescheduleBookingSchema, payload);
  if ("error" in input) return input;

  if (toLagosDate(input.date, input.time) <= new Date()) {
    return sendError("Choose a day and time in the future.", "date");
  }

  try {
    const { bank } = await getStoreSettings();

    return await transition(input.bookingId, ["requested", "rescheduled", "confirmed", "paid"], (current) => {
      if (input.date === current.date && input.time === current.time) {
        return sendError("That's the date already booked. Choose a different day or time.", "date");
      }

      const paid = current.paymentStatus === "paid";
      const fees: Record<string, number> = {};
      if (!paid) {
        if (input.serviceFee == null) return sendError("Enter the service price.", "serviceFee");
        if (!bank) return sendError("Add your bank details in Settings first, so the customer knows where to pay.");
        const homeFee = current.mode === "home" ? (input.homeFee ?? 0) : 0;
        Object.assign(fees, { serviceFee: input.serviceFee, homeFee, total: input.serviceFee + homeFee });
      }

      return withNote(input.note, {
        status: "rescheduled",
        proposed: { date: input.date, time: input.time },
        // Until the customer answers, an unpaid booking expires after the later of the two dates.
        expiresAt: bookingExpiresAt(input.date > current.date ? input.date : current.date),
        ...fees,
      });
    });
  } catch (error) {
    console.error("rescheduleBookingAction failed:", error);
    return sendError("The booking couldn't be updated. Please try again.");
  }
}

/** Admin: turn down a new request, optionally saying why. */
export async function declineBookingAction(payload: z.input<typeof bookingNoteSchema>): Promise<AdminResult> {
  if (!(await requireAdmin())) return sendError("You don't have permission to manage bookings.");
  const input = parseBody(bookingNoteSchema, payload);
  if ("error" in input) return input;

  try {
    return await transition(input.bookingId, ["requested"], () => withNote(input.note, { status: "declined" }));
  } catch (error) {
    console.error("declineBookingAction failed:", error);
    return sendError("The booking couldn't be updated. Please try again.");
  }
}

/** Admin: cancel an accepted booking (refund paid ones yourself), optionally saying why. */
export async function cancelBookingAction(payload: z.input<typeof bookingNoteSchema>): Promise<AdminResult> {
  if (!(await requireAdmin())) return sendError("You don't have permission to manage bookings.");
  const input = parseBody(bookingNoteSchema, payload);
  if ("error" in input) return input;

  try {
    return await transition(input.bookingId, ["rescheduled", "confirmed", "paid"], () =>
      withNote(input.note, { status: "cancelled", cancelReason: "admin" }, { proposed: 1 }),
    );
  } catch (error) {
    console.error("cancelBookingAction failed:", error);
    return sendError("The booking couldn't be updated. Please try again.");
  }
}

/** Admin: the customer's transfer arrived. */
export async function markBookingPaidAction(bookingId: string): Promise<AdminResult> {
  if (!(await requireAdmin())) return sendError("You don't have permission to manage bookings.");
  if (!isValidObjectId(bookingId)) return sendError("Booking not found.");

  try {
    return await transition(bookingId, ["confirmed"], () => ({ $set: { status: "paid", paymentStatus: "paid" } }));
  } catch (error) {
    console.error("markBookingPaidAction failed:", error);
    return sendError("The booking couldn't be updated. Please try again.");
  }
}

/** Admin: the service has been carried out. */
export async function completeBookingAction(bookingId: string): Promise<AdminResult> {
  if (!(await requireAdmin())) return sendError("You don't have permission to manage bookings.");
  if (!isValidObjectId(bookingId)) return sendError("Booking not found.");

  try {
    return await transition(bookingId, ["paid"], () => ({ $set: { status: "completed" } }));
  } catch (error) {
    console.error("completeBookingAction failed:", error);
    return sendError("The booking couldn't be updated. Please try again.");
  }
}
