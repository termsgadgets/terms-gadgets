import { expireOverdueBookings } from "@/lib/booking";

/**
 * Daily sweep (vercel.json → crons): cancels unpaid service bookings whose day
 * has passed and emails the customers. The same check also runs whenever
 * bookings are listed or changed, so this only covers quiet periods.
 *
 * Vercel sends `Authorization: Bearer $CRON_SECRET` when CRON_SECRET is set;
 * without it this endpoint refuses every request.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cancelled = await expireOverdueBookings();
  return Response.json({ cancelled });
}
