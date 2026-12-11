"use server";

import { createHold, releaseHold, SeatTakenError, setPaymentAccessCode } from "@/lib/bookings";
import { checkoutSchema, type CheckoutInput } from "@/lib/checkout-schema";
import { env } from "@/lib/env";
import { initializeTransaction, paymentsMode } from "@/lib/paystack";
import { getSeatMap } from "@/lib/trips";

export type CheckoutResult =
  | { ok: true; redirectUrl: string }
  | { ok: false; message: string; code?: "seat_taken"; fieldErrors?: Record<string, string[]> };

/**
 * Holds the chosen seats and starts a Paystack payment.
 * The booking is only confirmed later, from a verified Paystack result.
 */
export async function startCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    const flat = parsed.error.flatten();
    return { ok: false, message: flat.formErrors[0] ?? "Please check the highlighted details.", fieldErrors: flat.fieldErrors };
  }

  const { tripId, from, to, email, phone, passengers } = parsed.data;
  const map = await getSeatMap(tripId, from, to);
  if (!map) return { ok: false, message: "This departure is no longer available. Please search again." };

  const unknown = passengers.filter((p) => !map.seats.some((s) => s.label === p.seat));
  if (unknown.length) return { ok: false, code: "seat_taken", message: "Please choose your seats again." };
  const taken = passengers.filter((p) => map.seats.find((s) => s.label === p.seat)?.status !== "available");
  if (taken.length) {
    return { ok: false, code: "seat_taken", message: `Seat ${taken.map((p) => p.seat).join(", ")} was just taken. Please choose another.` };
  }

  let hold: Awaited<ReturnType<typeof createHold>>;
  try {
    hold = await createHold({ map, email, phone, passengers });
  } catch (e) {
    if (e instanceof SeatTakenError) return { ok: false, code: "seat_taken", message: e.message };
    console.error("createHold failed", e);
    return { ok: false, message: "We couldn’t reserve your seats just now. Please try again." };
  }

  const { booking, payment } = hold;
  const appUrl = env().APP_URL;

  try {
    if (paymentsMode() === "mock") {
      return { ok: true, redirectUrl: `/dev/mock-pay?reference=${encodeURIComponent(payment.reference)}` };
    }

    const init = await initializeTransaction({
      email,
      amountKobo: payment.amountKobo,
      reference: payment.reference,
      callbackUrl: `${appUrl}/checkout/return`,
      metadata: {
        booking_reference: booking.reference,
        trip: `${map.trip.fromCity} → ${map.trip.toCity}`,
        seats: passengers.map((p) => p.seat).join(", "),
        cancel_action: `${appUrl}/checkout/return?reference=${payment.reference}`,
      },
    });
    await setPaymentAccessCode(payment.id, init.access_code);
    return { ok: true, redirectUrl: init.authorization_url };
  } catch (e) {
    console.error("Paystack initialize failed", booking.reference, e);
    await releaseHold(booking.id);
    return { ok: false, message: "We couldn’t connect to our payment provider. Your seats have been released; please try again." };
  }
}
