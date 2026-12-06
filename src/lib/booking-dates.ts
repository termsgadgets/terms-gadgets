import { BOOKING_LEAD_MINUTES, BOOKING_TIME_SLOTS, BOOKING_WINDOW_DAYS } from "./constants";

/**
 * Booking dates and times are always in Lagos time (WAT, UTC+1, no daylight
 * saving), whatever the customer's or server's time zone. Days are kept as
 * "YYYY-MM-DD" strings and times as "HH:mm", so they never shift between zones.
 * Shared by the browser (calendar) and the server (validation, expiry).
 */

export const BOOKING_TIME_ZONE = "Africa/Lagos";
const LAGOS_OFFSET = "+01:00";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: BOOKING_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const clockFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: BOOKING_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Today in Lagos, "YYYY-MM-DD". */
export const lagosToday = (now = new Date()) => dayFormat.format(now);

/** Minutes since midnight in Lagos right now. */
export function lagosMinutesNow(now = new Date()) {
  const [h, m] = clockFormat.format(now).split(":").map(Number);
  return h * 60 + m;
}

const minutesOf = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

/** A real calendar day in "YYYY-MM-DD" form. */
export function isDateString(value: string) {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** "2026-12-31" + 1 → "2027-01-01". */
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The moment a Lagos day + time happens. */
export const toLagosDate = (date: string, time = "00:00") => new Date(`${date}T${time}:00${LAGOS_OFFSET}`);

/**
 * Unpaid bookings are cancelled once the day after the scheduled day is over
 * (midnight at the start of the second day after).
 */
export const bookingExpiresAt = (date: string) => toLagosDate(addDays(date, 2));

/** Last day customers can book. */
export const lastBookableDay = (today = lagosToday()) => addDays(today, BOOKING_WINDOW_DAYS);

/** Time slots still open on a day: all of them, except passed (or too soon) ones today. */
export function availableTimeSlots(date: string, now = new Date()) {
  const today = lagosToday(now);
  if (date < today) return [];
  if (date > today) return BOOKING_TIME_SLOTS;
  const earliest = lagosMinutesNow(now) + BOOKING_LEAD_MINUTES;
  return BOOKING_TIME_SLOTS.filter((slot) => minutesOf(slot) >= earliest);
}

/** Why a day can't be booked, or null if it can. */
export function unavailableReason(date: string, blockedDates: readonly string[], now = new Date()): string | null {
  if (!isDateString(date)) return "Choose a valid date";
  const today = lagosToday(now);
  if (date < today) return "That date has passed";
  if (date > lastBookableDay(today)) return `You can book up to ${BOOKING_WINDOW_DAYS} days ahead`;
  if (blockedDates.includes(date)) return "We're not available on that day";
  if (availableTimeSlots(date, now).length === 0) return "There are no times left today";
  return null;
}

const longDate = new Intl.DateTimeFormat("en-NG", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "2026-12-14" → "Mon, 14 Dec 2026". */
export const formatBookingDate = (date: string) => (isDateString(date) ? longDate.format(new Date(`${date}T00:00:00Z`)) : date);

/** "14:00" → "2:00 pm". */
export function formatBookingTime(time: string) {
  const [h, m] = time.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return time;
  const suffix = h < 12 ? "am" : "pm";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "Mon, 14 Dec 2026 at 2:00 pm". */
export const formatBookingSlot = (date: string, time: string) => `${formatBookingDate(date)} at ${formatBookingTime(time)}`;
