import "server-only";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireEnv } from "./env";
import type { getSeatMap } from "./trips";

/** How long seats are held while the passenger is on the Paystack page. */
export const HOLD_MINUTES = 15;

type SeatMap = NonNullable<Awaited<ReturnType<typeof getSeatMap>>>;

// ─── References & signed ticket links ──────────────────────────────────────

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no 0/O/1/I/L

export function newBookingReference() {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `EVR-${s}`;
}

const newPaymentReference = (bookingRef: string) => `${bookingRef}-${randomBytes(4).toString("hex")}`;

const sign = (reference: string) =>
  createHmac("sha256", requireEnv("SESSION_SECRET")).update(`ticket:${reference}`).digest("base64url").slice(0, 32);

/** Unguessable link to a booking's ticket; safe to put in emails. */
export function ticketPath(reference: string) {
  return `/tickets/${reference}?sig=${sign(reference)}`;
}

export function isValidTicketSig(reference: string, sig: string | undefined) {
  if (!sig) return false;
  const a = Buffer.from(sign(reference));
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ─── Errors ────────────────────────────────────────────────────────────────

/** Postgres exclusion_violation, raised by booking_seats_no_overlap. */
function isSeatConflict(e: unknown): boolean {
  for (let err = e as { code?: string; cause?: unknown } | undefined; err; err = err.cause as typeof err) {
    if (err.code === "23P01") return true;
  }
  return false;
}

export class SeatTakenError extends Error {
  constructor() {
    super("One of your seats was just taken. Please choose another.");
  }
}

// ─── Holds ─────────────────────────────────────────────────────────────────

/** Frees seats whose payment window has passed. Safe to call any time. */
export async function expireStaleHolds(tripId?: string) {
  return db.transaction(async (tx) => {
    const expired = await tx
      .update(schema.bookings)
      .set({ status: "expired" })
      .where(
        and(
          eq(schema.bookings.status, "pending_payment"),
          lt(schema.bookings.holdExpiresAt, new Date()),
          tripId ? eq(schema.bookings.tripId, tripId) : undefined,
        ),
      )
      .returning({ id: schema.bookings.id });

    if (expired.length) {
      const ids = expired.map((b) => b.id);
      await tx.update(schema.bookingSeats).set({ isActive: false }).where(inArray(schema.bookingSeats.bookingId, ids));
      await tx
        .update(schema.payments)
        .set({ status: "abandoned" })
        .where(and(inArray(schema.payments.bookingId, ids), eq(schema.payments.status, "initialized")));
    }
    return expired.length;
  });
}

export type HoldInput = {
  map: SeatMap;
  email: string;
  phone: string;
  passengers: { seat: string; name: string; emergencyPhone: string }[];
};

/**
 * Creates a pending booking holding the seats, plus a payment attempt.
 * The database rejects the insert if any seat was taken in the meantime.
 */
export async function createHold({ map, email, phone, passengers }: HoldInput) {
  const { trip } = map;
  await expireStaleHolds(trip.tripId);

  const totalKobo = trip.fareKobo * passengers.length;
  const holdExpiresAt = new Date(Date.now() + HOLD_MINUTES * 60_000);

  for (let attempt = 0; attempt < 3; attempt++) {
    const reference = newBookingReference();
    try {
      return await db.transaction(async (tx) => {
        const [booking] = await tx
          .insert(schema.bookings)
          .values({
            reference,
            tripId: trip.tripId,
            fromSeq: trip.fromSeq,
            toSeq: trip.toSeq,
            contactEmail: email,
            contactPhone: phone,
            totalKobo,
            holdExpiresAt,
            termsAcceptedAt: new Date(),
          })
          .returning();

        await tx.insert(schema.bookingSeats).values(
          passengers.map((p) => ({
            bookingId: booking.id,
            tripId: trip.tripId,
            fromSeq: trip.fromSeq,
            toSeq: trip.toSeq,
            seatLabel: p.seat,
            passengerName: p.name,
            emergencyContactPhone: p.emergencyPhone,
            fareKobo: trip.fareKobo,
          })),
        );

        const [payment] = await tx
          .insert(schema.payments)
          .values({ bookingId: booking.id, reference: newPaymentReference(reference), amountKobo: totalKobo })
          .returning();

        return { booking, payment };
      });
    } catch (e) {
      if (isSeatConflict(e)) throw new SeatTakenError();
      const msg = String((e as Error)?.message ?? e);
      if (msg.includes("bookings_reference_unique")) continue; // astronomically rare; retry
      throw e;
    }
  }
  throw new Error("Could not allocate a booking reference.");
}

/** Gives the seats back when we couldn't start the payment at all. */
export async function releaseHold(bookingId: string) {
  await db.transaction(async (tx) => {
    await tx
      .update(schema.bookings)
      .set({ status: "payment_failed", holdExpiresAt: null })
      .where(and(eq(schema.bookings.id, bookingId), eq(schema.bookings.status, "pending_payment")));
    await tx.update(schema.bookingSeats).set({ isActive: false }).where(eq(schema.bookingSeats.bookingId, bookingId));
  });
}

export async function setPaymentAccessCode(paymentId: string, accessCode: string) {
  await db.update(schema.payments).set({ accessCode }).where(eq(schema.payments.id, paymentId));
}

// ─── Payment outcomes (webhook, return page, dev mock) ─────────────────────

export type ChargeResult = {
  reference: string;
  status: "success" | "failed" | "abandoned";
  amountKobo: number;
  currency: string;
  paidAt?: string | null;
  channel?: string | null;
  raw: unknown;
};

export type ConfirmOutcome =
  | { kind: "confirmed"; bookingId: string; bookingReference: string; firstTime: boolean }
  | { kind: "needs_attention"; bookingId: string; bookingReference: string; reason: string; firstTime: boolean }
  | { kind: "failed"; bookingReference: string }
  | { kind: "unknown_reference" };

/**
 * Applies a verified Paystack charge result. Idempotent: webhooks, the
 * return page and retries can all call this for the same reference.
 */
export async function applyChargeResult(charge: ChargeResult): Promise<ConfirmOutcome> {
  return db.transaction(async (tx) => {
    const rows = await tx.execute<{ id: string; booking_id: string; amount_kobo: number; status: string }>(
      sql`SELECT id, booking_id, amount_kobo, status FROM payments WHERE reference = ${charge.reference} FOR UPDATE`,
    );
    const payment = rows.rows[0];
    if (!payment) return { kind: "unknown_reference" as const };

    const [booking] = await tx.select().from(schema.bookings).where(eq(schema.bookings.id, payment.booking_id)).for("update");

    // Already settled: report the current state without changing anything.
    if (payment.status === "success") {
      return booking.status === "confirmed"
        ? { kind: "confirmed" as const, bookingId: booking.id, bookingReference: booking.reference, firstTime: false }
        : { kind: "needs_attention" as const, bookingId: booking.id, bookingReference: booking.reference, reason: "already flagged", firstTime: false };
    }

    if (charge.status !== "success") {
      await tx.update(schema.payments).set({ status: charge.status, providerResponse: charge.raw }).where(eq(schema.payments.id, payment.id));
      // Keep the hold until it expires so the passenger can retry payment.
      return { kind: "failed" as const, bookingReference: booking.reference };
    }

    const amountOk = Number(payment.amount_kobo) === charge.amountKobo && charge.currency === "NGN";
    await tx
      .update(schema.payments)
      .set({
        status: "success",
        channel: charge.channel ?? null,
        paidAt: charge.paidAt ? new Date(charge.paidAt) : new Date(),
        providerResponse: charge.raw,
      })
      .where(eq(schema.payments.id, payment.id));

    const flag = async (reason: string) => {
      await tx
        .update(schema.bookings)
        .set({ status: "cancellation_requested", holdExpiresAt: null })
        .where(eq(schema.bookings.id, booking.id));
      await tx.insert(schema.refunds).values({
        bookingId: booking.id,
        paymentId: payment.id,
        amountKobo: charge.amountKobo,
        passengerReason: `Automatic: ${reason}`,
      });
      return { kind: "needs_attention" as const, bookingId: booking.id, bookingReference: booking.reference, reason, firstTime: true };
    };

    if (!amountOk) {
      return flag(`amount mismatch (expected ${payment.amount_kobo} kobo NGN, got ${charge.amountKobo} ${charge.currency})`);
    }

    if (booking.status === "pending_payment" || booking.status === "expired" || booking.status === "payment_failed") {
      // A late payment after the hold lapsed: try to take the seats back.
      if (booking.status !== "pending_payment") {
        try {
          // Nested transaction = savepoint, so a conflict doesn't abort the outer one.
          await tx.transaction(async (sp) => {
            await sp.update(schema.bookingSeats).set({ isActive: true }).where(eq(schema.bookingSeats.bookingId, booking.id));
          });
        } catch (e) {
          if (!isSeatConflict(e)) throw e;
          return flag("paid after the seat hold expired and a seat had been resold");
        }
      }
      await tx
        .update(schema.bookings)
        .set({ status: "confirmed", confirmedAt: new Date(), holdExpiresAt: null })
        .where(eq(schema.bookings.id, booking.id));
      return { kind: "confirmed" as const, bookingId: booking.id, bookingReference: booking.reference, firstTime: true };
    }

    // Booking was cancelled while a payment was in flight.
    return flag(`payment received while booking was ${booking.status}`);
  });
}

// ─── Reads ─────────────────────────────────────────────────────────────────

export async function getBookingForTicket(reference: string) {
  const res = await db.execute<{
    id: string;
    reference: string;
    status: (typeof schema.bookingStatus.enumValues)[number];
    contact_email: string;
    contact_phone: string;
    total_kobo: number;
    hold_expires_at: string | null;
    trip_id: string;
    depart_at: string;
    arrive_at: string;
    from_city: string;
    to_city: string;
    from_terminal: string;
    from_address: string | null;
    to_terminal: string;
    to_address: string | null;
  }>(sql`
    SELECT b.id, b.reference, b.status, b.contact_email, b.contact_phone, b.total_kobo, b.hold_expires_at, b.trip_id,
           tr.departure_at + make_interval(mins => fs.offset_minutes) AS depart_at,
           tr.departure_at + make_interval(mins => ts.offset_minutes) AS arrive_at,
           fc.name AS from_city, tc.name AS to_city,
           ft.name AS from_terminal, ft.address AS from_address,
           tt.name AS to_terminal, tt.address AS to_address
    FROM bookings b
    JOIN trips tr ON tr.id = b.trip_id
    JOIN route_stops fs ON fs.route_id = tr.route_id AND fs.seq = b.from_seq
    JOIN terminals ft ON ft.id = fs.terminal_id JOIN cities fc ON fc.id = ft.city_id
    JOIN route_stops ts ON ts.route_id = tr.route_id AND ts.seq = b.to_seq
    JOIN terminals tt ON tt.id = ts.terminal_id JOIN cities tc ON tc.id = tt.city_id
    WHERE b.reference = ${reference}`);
  const b = res.rows[0];
  if (!b) return null;

  const seats = await db
    .select({ seat: schema.bookingSeats.seatLabel, name: schema.bookingSeats.passengerName })
    .from(schema.bookingSeats)
    .where(eq(schema.bookingSeats.bookingId, b.id))
    .orderBy(sql`${schema.bookingSeats.seatLabel}::int`);

  return {
    ...b,
    totalKobo: Number(b.total_kobo),
    departAt: new Date(b.depart_at),
    arriveAt: new Date(b.arrive_at),
    holdExpiresAt: b.hold_expires_at ? new Date(b.hold_expires_at) : null,
    seats,
  };
}

export type TicketBooking = NonNullable<Awaited<ReturnType<typeof getBookingForTicket>>>;

export async function getPaymentByReference(reference: string) {
  const [p] = await db
    .select({ reference: schema.payments.reference, bookingId: schema.payments.bookingId, bookingReference: schema.bookings.reference })
    .from(schema.payments)
    .innerJoin(schema.bookings, eq(schema.bookings.id, schema.payments.bookingId))
    .where(eq(schema.payments.reference, reference));
  return p ?? null;
}
