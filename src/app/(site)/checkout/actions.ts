"use server";

import { randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { env } from "@/lib/env";
import { initializeTransaction, paymentsMode } from "@/lib/paystack";

/**
 * Starts a fresh payment attempt for a booking whose hold is still valid
 * (e.g. the passenger closed the Paystack page). Knowing the previous payment
 * reference is what authorises this.
 */
export async function retryPayment(previousReference: string): Promise<{ message: string }> {
  const [row] = await db
    .select({ booking: schema.bookings })
    .from(schema.payments)
    .innerJoin(schema.bookings, eq(schema.bookings.id, schema.payments.bookingId))
    .where(
      and(
        eq(schema.payments.reference, previousReference),
        eq(schema.bookings.status, "pending_payment"),
        gt(schema.bookings.holdExpiresAt, new Date()),
      ),
    );
  if (!row) return { message: "This seat hold has ended. Please search again to book." };

  const { booking } = row;
  const reference = `${booking.reference}-${randomBytes(4).toString("hex")}`;
  const [payment] = await db
    .insert(schema.payments)
    .values({ bookingId: booking.id, reference, amountKobo: booking.totalKobo })
    .returning();

  if (paymentsMode() === "mock") redirect(`/dev/mock-pay?reference=${encodeURIComponent(reference)}`);

  let authorizationUrl: string;
  try {
    const appUrl = env().APP_URL;
    const init = await initializeTransaction({
      email: booking.contactEmail,
      amountKobo: booking.totalKobo,
      reference,
      callbackUrl: `${appUrl}/checkout/return`,
      metadata: { booking_reference: booking.reference, cancel_action: `${appUrl}/checkout/return?reference=${reference}` },
    });
    await db.update(schema.payments).set({ accessCode: init.access_code }).where(eq(schema.payments.id, payment.id));
    authorizationUrl = init.authorization_url;
  } catch (e) {
    console.error("Paystack retry initialize failed", booking.reference, e);
    return { message: "We couldn’t reach our payment provider. Please try again in a moment." };
  }
  redirect(authorizationUrl);
}
