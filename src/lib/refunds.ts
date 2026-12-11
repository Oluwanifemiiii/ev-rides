import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { getBookingForTicket } from "./bookings";
import { emailEnabled, sendEmail } from "./email";
import { formatKobo } from "./money";
import { createRefund, paymentsMode } from "./paystack";

export class RefundError extends Error {}

/**
 * Creates a refund request for a confirmed booking (operator-initiated
 * cancellation, or a cancelled trip). Returns the refund id.
 */
export async function requestRefund(bookingId: string, reason: string, amountKobo?: number) {
  return db.transaction(async (tx) => {
    const [booking] = await tx.select().from(schema.bookings).where(eq(schema.bookings.id, bookingId)).for("update");
    if (!booking) throw new RefundError("Booking not found.");

    const open = await tx
      .select({ id: schema.refunds.id })
      .from(schema.refunds)
      .where(and(eq(schema.refunds.bookingId, bookingId), inArray(schema.refunds.status, ["requested", "approved", "processing", "failed"])));
    if (open[0]) return open[0].id;

    if (booking.status !== "confirmed" && booking.status !== "cancellation_requested") {
      throw new RefundError(`A ${booking.status.replace("_", " ")} booking can’t be refunded.`);
    }
    const [payment] = await tx
      .select()
      .from(schema.payments)
      .where(and(eq(schema.payments.bookingId, bookingId), eq(schema.payments.status, "success")));
    if (!payment) throw new RefundError("This booking has no successful payment to refund.");

    const amount = amountKobo ?? payment.amountKobo;
    if (amount <= 0 || amount > payment.amountKobo) throw new RefundError("Refund amount must be between ₦0 and the amount paid.");

    await tx.update(schema.bookings).set({ status: "cancellation_requested" }).where(eq(schema.bookings.id, bookingId));
    const [refund] = await tx
      .insert(schema.refunds)
      .values({ bookingId, paymentId: payment.id, amountKobo: amount, passengerReason: reason })
      .returning({ id: schema.refunds.id });
    return refund.id;
  });
}

/**
 * Operator approves a refund: frees the seats, then asks Paystack to return
 * the money. Safe to retry after a failure.
 */
export async function approveRefund(refundId: string, adminId: string, opts: { amountKobo?: number; note?: string } = {}) {
  const claimed = await db.transaction(async (tx) => {
    const [refund] = await tx.select().from(schema.refunds).where(eq(schema.refunds.id, refundId)).for("update");
    if (!refund) throw new RefundError("Refund not found.");
    if (refund.status !== "requested" && refund.status !== "failed") {
      throw new RefundError(`This refund is already ${refund.status}.`);
    }
    const [payment] = await tx.select().from(schema.payments).where(eq(schema.payments.id, refund.paymentId));
    const amount = opts.amountKobo ?? refund.amountKobo;
    if (amount <= 0 || amount > payment.amountKobo) throw new RefundError("Refund amount must be between ₦0 and the amount paid.");

    await tx
      .update(schema.refunds)
      .set({
        status: "approved",
        amountKobo: amount,
        operatorNote: opts.note?.trim() || refund.operatorNote,
        decidedByAdminId: adminId,
        decidedAt: new Date(),
      })
      .where(eq(schema.refunds.id, refundId));
    // An approved cancellation releases the seats for resale.
    await tx.update(schema.bookingSeats).set({ isActive: false }).where(eq(schema.bookingSeats.bookingId, refund.bookingId));
    await tx
      .update(schema.bookings)
      .set({ status: "cancellation_requested", cancelledAt: new Date() })
      .where(eq(schema.bookings.id, refund.bookingId));
    return { refund: { ...refund, amountKobo: amount }, paymentReference: payment.reference };
  });

  // Network call outside the transaction; a failure leaves the refund retryable.
  if (paymentsMode() === "mock") {
    await markRefund(refundId, "processed", { mock: true });
    return "processed" as const;
  }
  try {
    const res = await createRefund({
      transactionReference: claimed.paymentReference,
      amountKobo: claimed.refund.amountKobo,
      note: `Booking refund ${claimed.refund.id}`,
    });
    const processed = res.status === "processed";
    await db
      .update(schema.refunds)
      .set({ status: processed ? "processed" : "processing", providerRefundId: String(res.id), providerResponse: res })
      .where(eq(schema.refunds.id, refundId));
    if (processed) await markRefund(refundId, "processed", res);
    return processed ? ("processed" as const) : ("processing" as const);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await db.update(schema.refunds).set({ status: "failed", providerResponse: { error: message } }).where(eq(schema.refunds.id, refundId));
    throw new RefundError(`Paystack didn’t accept the refund: ${message}`);
  }
}

/**
 * Operator declines a refund. If the booking still holds its seats it goes
 * back to confirmed; otherwise it ends as cancelled without a refund.
 */
export async function rejectRefund(refundId: string, adminId: string, note: string) {
  if (!note.trim()) throw new RefundError("Add a note explaining the decision.");
  return db.transaction(async (tx) => {
    const [refund] = await tx.select().from(schema.refunds).where(eq(schema.refunds.id, refundId)).for("update");
    if (!refund) throw new RefundError("Refund not found.");
    if (refund.status !== "requested" && refund.status !== "failed") throw new RefundError(`This refund is already ${refund.status}.`);

    await tx
      .update(schema.refunds)
      .set({ status: "rejected", operatorNote: note.trim(), decidedByAdminId: adminId, decidedAt: new Date() })
      .where(eq(schema.refunds.id, refundId));

    const active = await tx
      .select({ id: schema.bookingSeats.id })
      .from(schema.bookingSeats)
      .where(and(eq(schema.bookingSeats.bookingId, refund.bookingId), eq(schema.bookingSeats.isActive, true)));
    await tx
      .update(schema.bookings)
      .set(active.length ? { status: "confirmed" } : { status: "cancelled", cancelledAt: new Date() })
      .where(eq(schema.bookings.id, refund.bookingId));
    return active.length ? ("confirmed" as const) : ("cancelled" as const);
  });
}

/** Final state for a refund (from approval in mock mode, or a Paystack webhook). */
async function markRefund(refundId: string, status: "processed" | "failed", providerResponse: unknown) {
  const done = await db.transaction(async (tx) => {
    const [refund] = await tx.select().from(schema.refunds).where(eq(schema.refunds.id, refundId)).for("update");
    if (!refund || refund.status === status) return null;
    await tx.update(schema.refunds).set({ status, providerResponse }).where(eq(schema.refunds.id, refundId));
    if (status === "processed") {
      await tx.update(schema.bookings).set({ status: "refunded" }).where(eq(schema.bookings.id, refund.bookingId));
      await tx.update(schema.payments).set({ status: "reversed" }).where(and(eq(schema.payments.id, refund.paymentId), sql`${refund.amountKobo} >= ${schema.payments.amountKobo}`));
    }
    return refund;
  });
  if (done && status === "processed") await emailRefundProcessed(done.bookingId, done.amountKobo);
}

/** Handles Paystack refund.* webhooks. Returns false if the refund isn't ours. */
export async function applyRefundEvent(event: string, data: Record<string, unknown>) {
  const providerId = data.id != null ? String(data.id) : null;
  const txRef = typeof data.transaction_reference === "string" ? data.transaction_reference : null;

  let [refund] = providerId
    ? await db.select({ id: schema.refunds.id }).from(schema.refunds).where(eq(schema.refunds.providerRefundId, providerId))
    : [];
  if (!refund && txRef) {
    [refund] = await db
      .select({ id: schema.refunds.id })
      .from(schema.refunds)
      .innerJoin(schema.payments, eq(schema.payments.id, schema.refunds.paymentId))
      .where(and(eq(schema.payments.reference, txRef), inArray(schema.refunds.status, ["approved", "processing"])));
  }
  if (!refund) return false;

  if (event === "refund.processed") await markRefund(refund.id, "processed", data);
  else if (event === "refund.failed") await markRefund(refund.id, "failed", data);
  else await db.update(schema.refunds).set({ status: "processing", providerResponse: data }).where(and(eq(schema.refunds.id, refund.id), eq(schema.refunds.status, "approved")));
  return true;
}

async function emailRefundProcessed(bookingId: string, amountKobo: number) {
  if (!emailEnabled()) return;
  try {
    const [b] = await db.select({ reference: schema.bookings.reference }).from(schema.bookings).where(eq(schema.bookings.id, bookingId));
    const t = b && (await getBookingForTicket(b.reference));
    if (!t) return;
    await sendEmail({
      to: t.contact_email,
      subject: `Refund for EV Rides booking ${t.reference}`,
      text: `We’ve refunded ${formatKobo(amountKobo)} for booking ${t.reference} (${t.from_city} → ${t.to_city}). Depending on your bank, it can take a few working days to appear.\n\nYour seats on this trip have been released.`,
      idempotencyKey: `refund-processed:${bookingId}`,
    });
  } catch (e) {
    console.error("Refund email failed", bookingId, e);
  }
}
