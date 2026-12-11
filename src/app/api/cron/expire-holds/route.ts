import { connection } from "next/server";
import { expireStaleHolds } from "@/lib/bookings";

/**
 * Housekeeping: marks lapsed seat holds as expired. Correctness doesn't
 * depend on this (availability ignores lapsed holds and checkout sweeps the
 * trip first); it keeps booking statuses tidy for the admin dashboard.
 *
 * Vercel Cron calls this with `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(request: Request) {
  await connection();
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const expired = await expireStaleHolds();
  return Response.json({ expired });
}
