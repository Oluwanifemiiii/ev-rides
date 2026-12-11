import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

/** Booking statuses that occupy a seat (sold or being reviewed). */
const SOLD = sql`('confirmed', 'cancellation_requested')`;

export type BookingStatus = (typeof schema.bookingStatus.enumValues)[number];
export type TripStatus = (typeof schema.tripStatus.enumValues)[number];
export type RefundStatus = (typeof schema.refundStatus.enumValues)[number];
export type EnquiryStatus = (typeof schema.enquiryStatus.enumValues)[number];

const toDate = (v: string | Date) => new Date(v);

// ─── Dashboard ─────────────────────────────────────────────────────────────

export async function getDashboard() {
  const res = await db.execute<{
    trips_today: number;
    passengers_today: number;
    revenue_today: number;
    revenue_7d: number;
    bookings_7d: number;
    refunds_open: number;
    refunds_failed: number;
    enquiries_new: number;
    holds_active: number;
  }>(sql`
    SELECT
      (SELECT count(*)::int FROM trips WHERE (departure_at AT TIME ZONE 'Africa/Lagos')::date = (now() AT TIME ZONE 'Africa/Lagos')::date AND status <> 'cancelled') AS trips_today,
      (SELECT count(*)::int FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id JOIN trips t ON t.id = bs.trip_id
         WHERE bs.is_active AND b.status IN ${SOLD}
           AND (t.departure_at AT TIME ZONE 'Africa/Lagos')::date = (now() AT TIME ZONE 'Africa/Lagos')::date) AS passengers_today,
      (SELECT coalesce(sum(amount_kobo), 0)::bigint FROM payments WHERE status = 'success'
         AND (paid_at AT TIME ZONE 'Africa/Lagos')::date = (now() AT TIME ZONE 'Africa/Lagos')::date) AS revenue_today,
      (SELECT coalesce(sum(amount_kobo), 0)::bigint FROM payments WHERE status = 'success' AND paid_at > now() - interval '7 days') AS revenue_7d,
      (SELECT count(*)::int FROM bookings WHERE confirmed_at > now() - interval '7 days') AS bookings_7d,
      (SELECT count(*)::int FROM refunds WHERE status = 'requested') AS refunds_open,
      (SELECT count(*)::int FROM refunds WHERE status = 'failed') AS refunds_failed,
      (SELECT count(*)::int FROM group_enquiries WHERE status = 'new') AS enquiries_new,
      (SELECT count(*)::int FROM bookings WHERE status = 'pending_payment' AND hold_expires_at > now()) AS holds_active`);
  const r = res.rows[0];
  return {
    tripsToday: Number(r.trips_today),
    passengersToday: Number(r.passengers_today),
    revenueTodayKobo: Number(r.revenue_today),
    revenue7dKobo: Number(r.revenue_7d),
    bookings7d: Number(r.bookings_7d),
    refundsOpen: Number(r.refunds_open),
    refundsFailed: Number(r.refunds_failed),
    enquiriesNew: Number(r.enquiries_new),
    holdsActive: Number(r.holds_active),
  };
}

// ─── Trips ─────────────────────────────────────────────────────────────────

export type TripRow = {
  id: string;
  departureAt: Date;
  status: TripStatus;
  routeCode: string;
  routeName: string;
  vehicle: string | null;
  totalSeats: number;
  blocked: number;
  passengers: number;
  held: number;
  /** Seats sold for the whole route (a seat sold on two separate legs counts once per leg). */
  revenueKobo: number;
};

/** Trips departing on a WAT date, with occupancy. */
export async function listTripsOn(ymd: string): Promise<TripRow[]> {
  const res = await db.execute<{
    id: string;
    departure_at: string;
    status: TripStatus;
    code: string;
    name: string;
    vehicle: string | null;
    total_seats: number;
    blocked: number;
    passengers: number;
    held: number;
    revenue: number;
  }>(sql`
    SELECT t.id, t.departure_at, t.status, r.code, r.name, v.name AS vehicle,
           jsonb_array_length(sl.seats) AS total_seats,
           coalesce(array_length(t.blocked_seats, 1), 0) AS blocked,
           (SELECT count(*)::int FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id
              WHERE bs.trip_id = t.id AND bs.is_active AND b.status IN ${SOLD}) AS passengers,
           (SELECT count(*)::int FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id
              WHERE bs.trip_id = t.id AND bs.is_active AND b.status = 'pending_payment' AND b.hold_expires_at > now()) AS held,
           (SELECT coalesce(sum(b.total_kobo), 0)::bigint FROM bookings b WHERE b.trip_id = t.id AND b.status IN ${SOLD}) AS revenue
    FROM trips t
    JOIN routes r ON r.id = t.route_id
    JOIN seat_layouts sl ON sl.id = t.seat_layout_id
    LEFT JOIN vehicles v ON v.id = t.vehicle_id
    WHERE (t.departure_at AT TIME ZONE 'Africa/Lagos')::date = ${ymd}::date
    ORDER BY t.departure_at, r.code`);
  return res.rows.map((r) => ({
    id: r.id,
    departureAt: toDate(r.departure_at),
    status: r.status,
    routeCode: r.code,
    routeName: r.name,
    vehicle: r.vehicle,
    totalSeats: Number(r.total_seats),
    blocked: Number(r.blocked),
    passengers: Number(r.passengers),
    held: Number(r.held),
    revenueKobo: Number(r.revenue),
  }));
}

export type ManifestRow = {
  bookingSeatId: string;
  bookingReference: string;
  bookingStatus: BookingStatus;
  seat: string;
  passengerName: string;
  passengerPhone: string | null;
  emergencyPhone: string;
  contactPhone: string;
  contactEmail: string;
  fromSeq: number;
  toSeq: number;
  fromCity: string;
  toCity: string;
  checkedInAt: Date | null;
};

export async function getTripDetail(tripId: string) {
  const [trip] = await db
    .select({
      id: schema.trips.id,
      departureAt: schema.trips.departureAt,
      status: schema.trips.status,
      blockedSeats: schema.trips.blockedSeats,
      notes: schema.trips.notes,
      vehicleId: schema.trips.vehicleId,
      routeId: schema.trips.routeId,
      routeCode: schema.routes.code,
      routeName: schema.routes.name,
      layout: schema.seatLayouts,
    })
    .from(schema.trips)
    .innerJoin(schema.routes, eq(schema.routes.id, schema.trips.routeId))
    .innerJoin(schema.seatLayouts, eq(schema.seatLayouts.id, schema.trips.seatLayoutId))
    .where(eq(schema.trips.id, tripId));
  if (!trip) return null;

  const stops = await db.execute<{ seq: number; offset_minutes: number; city: string; terminal: string }>(sql`
    SELECT rs.seq, rs.offset_minutes, c.name AS city, te.name AS terminal
    FROM route_stops rs JOIN terminals te ON te.id = rs.terminal_id JOIN cities c ON c.id = te.city_id
    WHERE rs.route_id = ${trip.routeId} ORDER BY rs.seq`);

  const manifest = await db.execute<{
    booking_seat_id: string;
    reference: string;
    status: BookingStatus;
    seat_label: string;
    passenger_name: string;
    passenger_phone: string | null;
    emergency_contact_phone: string;
    contact_phone: string;
    contact_email: string;
    from_seq: number;
    to_seq: number;
    checked_in_at: string | null;
  }>(sql`
    SELECT bs.id AS booking_seat_id, b.reference, b.status, bs.seat_label, bs.passenger_name, bs.passenger_phone,
           bs.emergency_contact_phone, b.contact_phone, b.contact_email, bs.from_seq, bs.to_seq, bs.checked_in_at
    FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id
    WHERE bs.trip_id = ${tripId} AND bs.is_active AND b.status IN ${SOLD}
    ORDER BY bs.from_seq, bs.seat_label::int`);

  const held = await db.execute<{ seat_label: string; from_seq: number; to_seq: number }>(sql`
    SELECT bs.seat_label, bs.from_seq, bs.to_seq FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id
    WHERE bs.trip_id = ${tripId} AND bs.is_active AND b.status = 'pending_payment' AND b.hold_expires_at > now()`);

  const vehicles = await db
    .select({ id: schema.vehicles.id, name: schema.vehicles.name, seatLayoutId: schema.vehicles.seatLayoutId })
    .from(schema.vehicles)
    .where(eq(schema.vehicles.isActive, true))
    .orderBy(asc(schema.vehicles.name));

  const stopRows = stops.rows.map((s) => ({ ...s, seq: Number(s.seq), offsetMinutes: Number(s.offset_minutes) }));
  const cityAt = (seq: number) => stopRows.find((s) => s.seq === seq)?.city ?? `Stop ${seq}`;

  const rows: ManifestRow[] = manifest.rows.map((m) => ({
    bookingSeatId: m.booking_seat_id,
    bookingReference: m.reference,
    bookingStatus: m.status,
    seat: m.seat_label,
    passengerName: m.passenger_name,
    passengerPhone: m.passenger_phone,
    emergencyPhone: m.emergency_contact_phone,
    contactPhone: m.contact_phone,
    contactEmail: m.contact_email,
    fromSeq: Number(m.from_seq),
    toSeq: Number(m.to_seq),
    fromCity: cityAt(Number(m.from_seq)),
    toCity: cityAt(Number(m.to_seq)),
    checkedInAt: m.checked_in_at ? toDate(m.checked_in_at) : null,
  }));

  return {
    trip,
    stops: stopRows,
    manifest: rows,
    held: held.rows.map((h) => ({ seat: h.seat_label, fromSeq: Number(h.from_seq), toSeq: Number(h.to_seq) })),
    vehicles,
  };
}

export async function getScheduleOptions() {
  const [routes, vehicles] = await Promise.all([
    db.select({ id: schema.routes.id, code: schema.routes.code, name: schema.routes.name }).from(schema.routes).where(eq(schema.routes.isActive, true)).orderBy(asc(schema.routes.code)),
    db.select({ id: schema.vehicles.id, name: schema.vehicles.name }).from(schema.vehicles).where(eq(schema.vehicles.isActive, true)).orderBy(asc(schema.vehicles.name)),
  ]);
  return { routes, vehicles };
}

// ─── Bookings ──────────────────────────────────────────────────────────────

export type BookingListRow = {
  reference: string;
  status: BookingStatus;
  contactEmail: string;
  contactPhone: string;
  passengers: string;
  totalKobo: number;
  createdAt: Date;
  departAt: Date;
  fromCity: string;
  toCity: string;
};

export async function searchBookings({ q, status }: { q?: string; status?: string }): Promise<BookingListRow[]> {
  const term = q?.trim();
  const like = term ? `%${term.replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;
  const phoneDigits = term?.replace(/\D/g, "");
  const validStatus = (schema.bookingStatus.enumValues as readonly string[]).includes(status ?? "") ? status : null;

  const res = await db.execute<{
    reference: string;
    status: BookingStatus;
    contact_email: string;
    contact_phone: string;
    passengers: string;
    total_kobo: number;
    created_at: string;
    depart_at: string;
    from_city: string;
    to_city: string;
  }>(sql`
    SELECT b.reference, b.status, b.contact_email, b.contact_phone, b.total_kobo, b.created_at,
           (SELECT string_agg(bs.passenger_name, ', ' ORDER BY bs.seat_label::int) FROM booking_seats bs WHERE bs.booking_id = b.id) AS passengers,
           t.departure_at + make_interval(mins => fs.offset_minutes) AS depart_at,
           fc.name AS from_city, tc.name AS to_city
    FROM bookings b
    JOIN trips t ON t.id = b.trip_id
    JOIN route_stops fs ON fs.route_id = t.route_id AND fs.seq = b.from_seq
    JOIN terminals ft ON ft.id = fs.terminal_id JOIN cities fc ON fc.id = ft.city_id
    JOIN route_stops ts ON ts.route_id = t.route_id AND ts.seq = b.to_seq
    JOIN terminals tt ON tt.id = ts.terminal_id JOIN cities tc ON tc.id = tt.city_id
    WHERE TRUE
      ${validStatus ? sql`AND b.status = ${validStatus}` : validStatus === null && !status ? sql`AND b.status NOT IN ('expired', 'payment_failed')` : sql``}
      ${
        like
          ? sql`AND (b.reference ILIKE ${like} OR b.contact_email ILIKE ${like}
                 ${phoneDigits && phoneDigits.length >= 6 ? sql`OR regexp_replace(b.contact_phone, '\D', '', 'g') LIKE ${`%${phoneDigits.slice(-10)}%`}` : sql``}
                 OR EXISTS (SELECT 1 FROM booking_seats bs WHERE bs.booking_id = b.id AND bs.passenger_name ILIKE ${like}))`
          : sql``
      }
    ORDER BY b.created_at DESC
    LIMIT 100`);
  return res.rows.map((r) => ({
    reference: r.reference,
    status: r.status,
    contactEmail: r.contact_email,
    contactPhone: r.contact_phone,
    passengers: r.passengers ?? "",
    totalKobo: Number(r.total_kobo),
    createdAt: toDate(r.created_at),
    departAt: toDate(r.depart_at),
    fromCity: r.from_city,
    toCity: r.to_city,
  }));
}

export async function getBookingAdmin(reference: string) {
  const [booking] = await db.select().from(schema.bookings).where(eq(schema.bookings.reference, reference));
  if (!booking) return null;
  const [seats, payments, refunds] = await Promise.all([
    db.select().from(schema.bookingSeats).where(eq(schema.bookingSeats.bookingId, booking.id)).orderBy(sql`${schema.bookingSeats.seatLabel}::int`),
    db.select().from(schema.payments).where(eq(schema.payments.bookingId, booking.id)).orderBy(desc(schema.payments.createdAt)),
    db
      .select({ refund: schema.refunds, decidedBy: schema.adminUsers.name })
      .from(schema.refunds)
      .leftJoin(schema.adminUsers, eq(schema.adminUsers.id, schema.refunds.decidedByAdminId))
      .where(eq(schema.refunds.bookingId, booking.id))
      .orderBy(desc(schema.refunds.createdAt)),
  ]);
  return { booking, seats, payments, refunds };
}

// ─── Refunds ───────────────────────────────────────────────────────────────

export type RefundRow = {
  id: string;
  status: RefundStatus;
  amountKobo: number;
  paidKobo: number;
  reason: string | null;
  operatorNote: string | null;
  createdAt: Date;
  decidedAt: Date | null;
  decidedBy: string | null;
  bookingReference: string;
  bookingStatus: BookingStatus;
  contactEmail: string;
  departAt: Date;
  route: string;
  seatsActive: boolean;
};

export async function listRefunds(filter: "open" | "all"): Promise<RefundRow[]> {
  const res = await db.execute<{
    id: string;
    status: RefundStatus;
    amount_kobo: number;
    paid_kobo: number;
    passenger_reason: string | null;
    operator_note: string | null;
    created_at: string;
    decided_at: string | null;
    decided_by: string | null;
    reference: string;
    booking_status: BookingStatus;
    contact_email: string;
    departure_at: string;
    route: string;
    seats_active: boolean;
  }>(sql`
    SELECT rf.id, rf.status, rf.amount_kobo, p.amount_kobo AS paid_kobo, rf.passenger_reason, rf.operator_note,
           rf.created_at, rf.decided_at, a.name AS decided_by,
           b.reference, b.status AS booking_status, b.contact_email, t.departure_at, r.name AS route,
           EXISTS (SELECT 1 FROM booking_seats bs WHERE bs.booking_id = b.id AND bs.is_active) AS seats_active
    FROM refunds rf
    JOIN bookings b ON b.id = rf.booking_id
    JOIN payments p ON p.id = rf.payment_id
    JOIN trips t ON t.id = b.trip_id
    JOIN routes r ON r.id = t.route_id
    LEFT JOIN admin_users a ON a.id = rf.decided_by_admin_id
    ${filter === "open" ? sql`WHERE rf.status IN ('requested', 'approved', 'processing', 'failed')` : sql``}
    ORDER BY (rf.status = 'requested') DESC, rf.created_at DESC
    LIMIT 200`);
  return res.rows.map((r) => ({
    id: r.id,
    status: r.status,
    amountKobo: Number(r.amount_kobo),
    paidKobo: Number(r.paid_kobo),
    reason: r.passenger_reason,
    operatorNote: r.operator_note,
    createdAt: toDate(r.created_at),
    decidedAt: r.decided_at ? toDate(r.decided_at) : null,
    decidedBy: r.decided_by,
    bookingReference: r.reference,
    bookingStatus: r.booking_status,
    contactEmail: r.contact_email,
    departAt: toDate(r.departure_at),
    route: r.route,
    seatsActive: Boolean(r.seats_active),
  }));
}

// ─── Enquiries ─────────────────────────────────────────────────────────────

export async function listEnquiries(status?: string) {
  const valid = (schema.enquiryStatus.enumValues as readonly string[]).includes(status ?? "") ? (status as EnquiryStatus) : null;
  const res = await db.execute<{
    id: string;
    reference: string;
    contact_name: string;
    organisation: string | null;
    email: string;
    phone: string;
    from_city: string | null;
    to_city: string | null;
    travel_date: string | null;
    return_date: string | null;
    passengers: number;
    trip_purpose: string | null;
    notes: string | null;
    status: EnquiryStatus;
    created_at: string;
  }>(sql`
    SELECT e.*, fc.name AS from_city, tc.name AS to_city
    FROM group_enquiries e
    LEFT JOIN cities fc ON fc.id = e.from_city_id
    LEFT JOIN cities tc ON tc.id = e.to_city_id
    ${valid ? sql`WHERE e.status = ${valid}` : sql``}
    ORDER BY (e.status = 'new') DESC, e.created_at DESC
    LIMIT 200`);
  return res.rows.map((e) => ({ ...e, passengers: Number(e.passengers), createdAt: toDate(e.created_at) }));
}

// ─── Settings ──────────────────────────────────────────────────────────────

export async function getSettings() {
  const routes = await db.execute<{
    id: string;
    code: string;
    name: string;
    stops: { seq: number; city: string; offset: number }[];
  }>(sql`
    SELECT r.id, r.code, r.name,
           (SELECT json_agg(json_build_object('seq', rs.seq, 'city', c.name, 'offset', rs.offset_minutes) ORDER BY rs.seq)
              FROM route_stops rs JOIN terminals te ON te.id = rs.terminal_id JOIN cities c ON c.id = te.city_id
              WHERE rs.route_id = r.id) AS stops
    FROM routes r ORDER BY r.code`);

  const fares = await db
    .select({ id: schema.fares.id, routeId: schema.fares.routeId, fromSeq: schema.fares.fromSeq, toSeq: schema.fares.toSeq, amountKobo: schema.fares.amountKobo })
    .from(schema.fares)
    .where(sql`${schema.fares.tripId} IS NULL`);

  const terminals = await db
    .select({ id: schema.terminals.id, name: schema.terminals.name, address: schema.terminals.address, city: schema.cities.name })
    .from(schema.terminals)
    .innerJoin(schema.cities, eq(schema.cities.id, schema.terminals.cityId))
    .orderBy(asc(schema.cities.sortOrder));

  const vehicles = await db
    .select({
      id: schema.vehicles.id,
      name: schema.vehicles.name,
      model: schema.vehicles.model,
      plateNumber: schema.vehicles.plateNumber,
      isActive: schema.vehicles.isActive,
      layout: schema.seatLayouts.name,
      seats: sql<number>`jsonb_array_length(${schema.seatLayouts.seats})`,
    })
    .from(schema.vehicles)
    .innerJoin(schema.seatLayouts, eq(schema.seatLayouts.id, schema.vehicles.seatLayoutId))
    .orderBy(asc(schema.vehicles.name));

  const layouts = await db.select({ id: schema.seatLayouts.id, name: schema.seatLayouts.name }).from(schema.seatLayouts);

  return {
    routes: routes.rows.map((r) => ({
      ...r,
      fares: r.stops.flatMap((from) =>
        r.stops
          .filter((to) => to.seq > from.seq)
          .map((to) => ({
            fromSeq: from.seq,
            toSeq: to.seq,
            label: `${from.city} → ${to.city}`,
            amountKobo: fares.find((f) => f.routeId === r.id && f.fromSeq === from.seq && f.toSeq === to.seq)?.amountKobo ?? null,
          })),
      ),
    })),
    terminals,
    vehicles: vehicles.map((v) => ({ ...v, seats: Number(v.seats) })),
    layouts,
  };
}

export async function listStaff() {
  return db.select().from(schema.adminUsers).orderBy(desc(schema.adminUsers.isActive), asc(schema.adminUsers.name));
}
