import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { applyChargeResult, getPaymentByReference, ticketPath } from "@/lib/bookings";
import { afterCharge } from "@/lib/notifications";
import { paymentsMode, verifyTransaction } from "@/lib/paystack";

/**
 * Paystack sends the passenger here (?reference=…) after checkout. We verify
 * the transaction server-side, so the ticket appears instantly even if the
 * webhook hasn't arrived yet. The browser is never trusted on its own.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const reference = url.searchParams.get("reference") ?? url.searchParams.get("trxref");
  const to = (path: string) => Response.redirect(new URL(path, url), 303);

  if (!reference) return to("/");
  const payment = await getPaymentByReference(reference);
  if (!payment) return to("/");

  if (paymentsMode() === "paystack") {
    try {
      const tx = await verifyTransaction(reference);
      if (tx.status === "success" || tx.status === "failed" || tx.status === "abandoned") {
        const outcome = await applyChargeResult({
          reference,
          status: tx.status,
          amountKobo: tx.amount,
          currency: tx.currency,
          paidAt: tx.paid_at,
          channel: tx.channel,
          raw: tx,
        });
        await afterCharge(outcome);
      }
    } catch (e) {
      // The webhook will still confirm it; the ticket page shows "confirming".
      console.error("Paystack verify failed on return", reference, e);
    }
  }

  const [p] = await db.select({ status: schema.payments.status }).from(schema.payments).where(eq(schema.payments.reference, reference));
  if (p?.status === "success") return to(ticketPath(payment.bookingReference));
  return to(`/checkout/payment?reference=${encodeURIComponent(reference)}`);
}
