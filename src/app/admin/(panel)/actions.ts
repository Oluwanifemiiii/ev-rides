"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireAdmin, requireOwner } from "@/lib/admin-auth";
import { expireStaleHolds, getBookingForTicket, ticketPath } from "@/lib/bookings";
import { emailEnabled, sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { formatDate, formatTime } from "@/lib/format";
import { nairaToKobo } from "@/lib/money";
import { resendTicketEmail } from "@/lib/notifications";
import { approveRefund, RefundError, rejectRefund, requestRefund } from "@/lib/refunds";

export type ActionState = { ok?: boolean; message?: string } | undefined;

const ok = (message: string): ActionState => {
  refresh();
  return { ok: true, message };
};
const fail = (message: string): ActionState => ({ ok: false, message });
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** Turns expected errors into messages; logs and hides the rest. */
async function guard(fn: () => Promise<ActionState>): Promise<ActionState> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof RefundError) return fail(e.message);
    if (e && typeof e === "object" && "digest" in e) throw e; // redirect / notFound
    console.error("Admin action failed", e);
    return fail("Something went wrong. Please try again.");
  }
}

// ─── Trips ─────────────────────────────────────────────────────────────────

const scheduleSchema = z
  .object({
    routeId: z.string().uuid("Choose a route."),
    vehicleId: z.string().uuid("Choose a vehicle."),
    fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a start date."),
    toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose an end date."),
    times: z
      .string()
      .transform((s) => s.split(/[,\s]+/).filter(Boolean))
      .pipe(z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Times must look like 07:00, 13:30.")).min(1, "Add at least one departure time.")),
  })
  .refine((v) => v.toDate >= v.fromDate, { message: "End date is before start date." })
  .refine((v) => (Date.parse(v.toDate) - Date.parse(v.fromDate)) / 86_400_000 <= 92, { message: "Schedule at most 3 months at a time." });

export async function createSchedule(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = scheduleSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { routeId, vehicleId, fromDate, toDate, times } = parsed.data;

  return guard(async () => {
    const [vehicle] = await db.select().from(schema.vehicles).where(eq(schema.vehicles.id, vehicleId));
    if (!vehicle) return fail("Vehicle not found.");

    const wanted: Date[] = [];
    for (let d = fromDate; d <= toDate; d = nextDay(d)) {
      for (const t of times) wanted.push(new Date(`${d}T${t}:00+01:00`));
    }
    const future = wanted.filter((d) => d.getTime() > Date.now());
    if (!future.length) return fail("All of those departures are in the past.");

    const existing = await db
      .select({ at: schema.trips.departureAt })
      .from(schema.trips)
      .where(and(eq(schema.trips.routeId, routeId), inArray(schema.trips.departureAt, future), sql`${schema.trips.status} <> 'cancelled'`));
    const taken = new Set(existing.map((e) => e.at.getTime()));
    const toCreate = future.filter((d) => !taken.has(d.getTime()));

    if (toCreate.length) {
      await db.insert(schema.trips).values(
        toCreate.map((departureAt) => ({ routeId, vehicleId, seatLayoutId: vehicle.seatLayoutId, departureAt })),
      );
    }
    const skipped = wanted.length - toCreate.length;
    return ok(`Added ${toCreate.length} ${toCreate.length === 1 ? "trip" : "trips"}${skipped ? ` (${skipped} skipped: already scheduled or in the past)` : ""}.`);
  });
}

function nextDay(ymd: string) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

const TRIP_FLOW = ["scheduled", "boarding", "departed", "completed"] as const;

export async function setTripStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const tripId = str(fd, "tripId");
  const status = str(fd, "status") as (typeof TRIP_FLOW)[number];
  if (!TRIP_FLOW.includes(status)) return fail("Unknown status.");
  return guard(async () => {
    const res = await db
      .update(schema.trips)
      .set({ status })
      .where(and(eq(schema.trips.id, tripId), sql`${schema.trips.status} <> 'cancelled'`))
      .returning({ id: schema.trips.id });
    return res.length ? ok(`Trip marked ${status}.`) : fail("A cancelled trip can’t change status.");
  });
}

export async function setTripVehicle(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const tripId = str(fd, "tripId");
  const vehicleId = str(fd, "vehicleId");
  return guard(async () => {
    const [[trip], [vehicle]] = await Promise.all([
      db.select().from(schema.trips).where(eq(schema.trips.id, tripId)),
      db.select().from(schema.vehicles).where(eq(schema.vehicles.id, vehicleId)),
    ]);
    if (!trip || !vehicle) return fail("Trip or vehicle not found.");
    if (vehicle.seatLayoutId !== trip.seatLayoutId) {
      const [{ n }] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(schema.bookingSeats)
        .where(and(eq(schema.bookingSeats.tripId, tripId), eq(schema.bookingSeats.isActive, true)));
      if (n > 0) return fail("That vehicle has a different seat layout and this trip already has bookings.");
    }
    await db.update(schema.trips).set({ vehicleId, seatLayoutId: vehicle.seatLayoutId }).where(eq(schema.trips.id, tripId));
    return ok(`Vehicle set to ${vehicle.name}.`);
  });
}

export async function toggleSeatBlock(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const tripId = str(fd, "tripId");
  const seat = str(fd, "seat");
  return guard(async () => {
    const [trip] = await db.select().from(schema.trips).where(eq(schema.trips.id, tripId));
    if (!trip) return fail("Trip not found.");
    if (trip.blockedSeats.includes(seat)) {
      await db.update(schema.trips).set({ blockedSeats: trip.blockedSeats.filter((s) => s !== seat) }).where(eq(schema.trips.id, tripId));
      return ok(`Seat ${seat} is on sale again.`);
    }
    const busy = await db.execute(sql`
      SELECT 1 FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id
      WHERE bs.trip_id = ${tripId} AND bs.seat_label = ${seat} AND bs.is_active
        AND (b.status IN ('confirmed', 'cancellation_requested') OR (b.status = 'pending_payment' AND b.hold_expires_at > now()))
      LIMIT 1`);
    if (busy.rows.length) return fail(`Seat ${seat} is booked or held, so it can’t be blocked.`);
    await db.update(schema.trips).set({ blockedSeats: [...trip.blockedSeats, seat] }).where(eq(schema.trips.id, tripId));
    return ok(`Seat ${seat} blocked from sale.`);
  });
}

export async function toggleCheckIn(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = str(fd, "bookingSeatId");
  return guard(async () => {
    await db
      .update(schema.bookingSeats)
      .set({ checkedInAt: sql`CASE WHEN ${schema.bookingSeats.checkedInAt} IS NULL THEN now() ELSE NULL END` })
      .where(eq(schema.bookingSeats.id, id));
    return ok("Updated.");
  });
}

/**
 * Cancels a trip: stops sales, ends open holds and creates a full refund
 * request for every paid booking (approved from the Refunds page).
 */
export async function cancelTrip(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const tripId = str(fd, "tripId");
  const reason = str(fd, "reason");
  if (str(fd, "confirm") !== "CANCEL") return fail("Type CANCEL to confirm.");
  if (!reason) return fail("Give a reason; passengers will see it.");

  return guard(async () => {
    const [trip] = await db
      .update(schema.trips)
      .set({ status: "cancelled", notes: reason })
      .where(and(eq(schema.trips.id, tripId), sql`${schema.trips.status} IN ('scheduled', 'boarding')`))
      .returning();
    if (!trip) return fail("Only a scheduled or boarding trip can be cancelled.");

    await db
      .update(schema.bookings)
      .set({ holdExpiresAt: new Date(0) })
      .where(and(eq(schema.bookings.tripId, tripId), eq(schema.bookings.status, "pending_payment")));
    await expireStaleHolds(tripId);

    const paid = await db
      .select({ id: schema.bookings.id, reference: schema.bookings.reference })
      .from(schema.bookings)
      .where(and(eq(schema.bookings.tripId, tripId), eq(schema.bookings.status, "confirmed")));
    for (const b of paid) await requestRefund(b.id, `Trip cancelled by operator: ${reason}`);

    if (emailEnabled()) {
      for (const b of paid) {
        const t = await getBookingForTicket(b.reference);
        if (!t) continue;
        await sendEmail({
          to: t.contact_email,
          subject: `Your EV Rides trip on ${formatDate(t.departAt)} has been cancelled`,
          text: `We’re sorry: the ${formatTime(t.departAt)} ${t.from_city} → ${t.to_city} trip on ${formatDate(t.departAt)} (booking ${t.reference}) has been cancelled.\n\nReason: ${reason}\n\nWe’ll refund your payment in full to the card or account you paid with. Reply to this email if you have any questions.`,
          idempotencyKey: `trip-cancelled:${b.id}`,
        }).catch((e) => console.error("Trip-cancel email failed", b.reference, e));
      }
    }
    return ok(`Trip cancelled. ${paid.length} refund ${paid.length === 1 ? "request" : "requests"} created for review.`);
  });
}

// ─── Bookings & refunds ────────────────────────────────────────────────────

export async function cancelAndRefund(_: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const bookingId = str(fd, "bookingId");
  const note = str(fd, "note");
  const naira = Number(str(fd, "amount"));
  if (!note) return fail("Add a note: why is this booking being cancelled?");
  if (!Number.isFinite(naira) || naira <= 0) return fail("Enter the amount to refund.");
  return guard(async () => {
    const refundId = await requestRefund(bookingId, `Cancelled by operator: ${note}`, nairaToKobo(naira));
    const result = await approveRefund(refundId, admin.id, { amountKobo: nairaToKobo(naira), note });
    return ok(result === "processed" ? "Booking cancelled and refunded." : "Booking cancelled. Paystack is processing the refund.");
  });
}

export async function cancelWithoutRefund(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const bookingId = str(fd, "bookingId");
  const note = str(fd, "note");
  if (!note) return fail("Add a note: why is this booking being cancelled without a refund?");
  return guard(async () => {
    const done = await db.transaction(async (tx) => {
      const [b] = await tx
        .update(schema.bookings)
        .set({ status: "cancelled", cancelledAt: new Date() })
        .where(and(eq(schema.bookings.id, bookingId), eq(schema.bookings.status, "confirmed")))
        .returning({ id: schema.bookings.id });
      if (!b) return false;
      await tx.update(schema.bookingSeats).set({ isActive: false }).where(eq(schema.bookingSeats.bookingId, bookingId));
      return true;
    });
    if (!done) return fail("Only a confirmed booking can be cancelled this way.");
    console.info(`Booking ${bookingId} cancelled without refund: ${note}`);
    return ok("Booking cancelled. Seats are back on sale.");
  });
}

export async function resendTicket(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  if (!emailEnabled()) return fail("Email isn’t set up yet (RESEND_API_KEY). Copy the ticket link instead.");
  return guard(async () => {
    await resendTicketEmail(str(fd, "reference"));
    return ok("Ticket email sent.");
  });
}

export async function approveRefundAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const naira = Number(str(fd, "amount"));
  if (!Number.isFinite(naira) || naira <= 0) return fail("Enter the amount to refund.");
  return guard(async () => {
    const result = await approveRefund(str(fd, "refundId"), admin.id, { amountKobo: nairaToKobo(naira), note: str(fd, "note") });
    return ok(result === "processed" ? "Refunded." : "Approved. Paystack is processing the refund.");
  });
}

export async function rejectRefundAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  return guard(async () => {
    const outcome = await rejectRefund(str(fd, "refundId"), admin.id, str(fd, "note"));
    return ok(outcome === "confirmed" ? "Refund declined. The booking stays confirmed." : "Refund declined. The booking is cancelled.");
  });
}

/** Ticket link for staff to send by WhatsApp/SMS when email isn't available. */
export async function ticketLink(reference: string) {
  await requireAdmin();
  return `${env().APP_URL}${ticketPath(reference)}`;
}

// ─── Enquiries ─────────────────────────────────────────────────────────────

export async function setEnquiryStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const status = str(fd, "status");
  if (!(schema.enquiryStatus.enumValues as readonly string[]).includes(status)) return fail("Unknown status.");
  return guard(async () => {
    await db
      .update(schema.groupEnquiries)
      .set({ status: status as (typeof schema.enquiryStatus.enumValues)[number], assignedAdminId: admin.id })
      .where(eq(schema.groupEnquiries.id, str(fd, "id")));
    return ok("Saved.");
  });
}

// ─── Settings ──────────────────────────────────────────────────────────────

export async function saveFares(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const routeId = str(fd, "routeId");
  const entries = [...fd.entries()].filter(([k]) => k.startsWith("fare:"));
  const rows: { fromSeq: number; toSeq: number; amountKobo: number }[] = [];
  for (const [k, v] of entries) {
    const [, from, to] = k.split(":");
    const naira = Number(String(v).replace(/,/g, ""));
    if (String(v).trim() === "") continue;
    if (!Number.isFinite(naira) || naira < 100 || naira > 1_000_000) return fail("Fares must be between ₦100 and ₦1,000,000.");
    rows.push({ fromSeq: Number(from), toSeq: Number(to), amountKobo: nairaToKobo(naira) });
  }
  return guard(async () => {
    for (const r of rows) {
      await db
        .insert(schema.fares)
        .values({ routeId, ...r })
        .onConflictDoUpdate({
          target: [schema.fares.routeId, schema.fares.tripId, schema.fares.fromSeq, schema.fares.toSeq],
          set: { amountKobo: r.amountKobo },
        });
    }
    return ok("Fares saved. New bookings use them straight away; existing bookings keep what they paid.");
  });
}

export async function saveTerminal(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const name = str(fd, "name");
  if (name.length < 3) return fail("Enter the terminal name.");
  return guard(async () => {
    await db.update(schema.terminals).set({ name, address: str(fd, "address") || null }).where(eq(schema.terminals.id, str(fd, "id")));
    return ok("Terminal saved.");
  });
}

export async function saveVehicle(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = str(fd, "id");
  const name = str(fd, "name");
  const model = str(fd, "model");
  const plateNumber = str(fd, "plateNumber").toUpperCase() || null;
  const isActive = fd.get("isActive") === "on";
  if (!name || !model) return fail("Enter a name and model.");
  return guard(async () => {
    try {
      if (id) {
        await db.update(schema.vehicles).set({ name, model, plateNumber, isActive }).where(eq(schema.vehicles.id, id));
      } else {
        const seatLayoutId = str(fd, "seatLayoutId");
        if (!seatLayoutId) return fail("Choose a seat layout.");
        await db.insert(schema.vehicles).values({ name, model, plateNumber, seatLayoutId, isActive: true });
      }
    } catch (e) {
      if (String((e as { cause?: { code?: string } }).cause?.code) === "23505") return fail("Another vehicle already has that plate number.");
      throw e;
    }
    return ok(id ? "Vehicle saved." : `${name} added.`);
  });
}

// ─── Staff (owner only) ────────────────────────────────────────────────────

export async function addStaff(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOwner();
  const email = str(fd, "email").toLowerCase();
  const name = str(fd, "name");
  const role = str(fd, "role") === "owner" ? "owner" : "staff";
  if (!z.string().email().safeParse(email).success) return fail("Enter a valid email.");
  if (!name) return fail("Enter their name.");
  return guard(async () => {
    await db
      .insert(schema.adminUsers)
      .values({ email, name, role })
      .onConflictDoUpdate({ target: schema.adminUsers.email, set: { name, role, isActive: true } });
    return ok(`${name} can now sign in with ${email}.`);
  });
}

export async function setStaffActive(_: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireOwner();
  const id = str(fd, "id");
  const active = str(fd, "active") === "true";
  if (id === me.id) return fail("You can’t deactivate yourself.");
  return guard(async () => {
    await db.update(schema.adminUsers).set({ isActive: active }).where(eq(schema.adminUsers.id, id));
    if (!active) await db.delete(schema.sessions).where(eq(schema.sessions.adminUserId, id));
    return ok(active ? "Access restored." : "Access removed and signed out.");
  });
}

export async function goToBooking(fd: FormData) {
  await requireAdmin();
  const ref = str(fd, "reference").toUpperCase();
  redirect(ref ? `/admin/bookings/${encodeURIComponent(ref)}` : "/admin/bookings");
}
