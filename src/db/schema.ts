import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Money is always stored in kobo (₦1 = 100 kobo), matching Paystack's API.
 *
 * Seat inventory is per leg: a route is an ordered list of stops, and every
 * booked seat covers a [from_seq, to_seq) range of that list. Two active seats
 * on the same trip may share a label only if their ranges don't overlap; this
 * is enforced by an exclusion constraint added in a custom migration
 * (see drizzle/*_seat_overlap.sql), so double-booking is impossible even
 * under concurrent checkouts.
 */

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// ─── Enums ──────────────────────────────────────────────────────────────────

export const tripStatus = pgEnum("trip_status", ["scheduled", "boarding", "departed", "completed", "cancelled"]);

export const bookingStatus = pgEnum("booking_status", [
  "pending_payment", // seats held, waiting for Paystack
  "confirmed", // paid (verified via webhook)
  "cancellation_requested", // passenger asked to cancel, awaiting operator
  "cancelled", // cancelled, no money moved (or refund rejected)
  "refunded", // cancelled and refund processed
  "expired", // hold timed out before payment
  "payment_failed",
]);

export const paymentStatus = pgEnum("payment_status", ["initialized", "success", "failed", "abandoned", "reversed"]);

export const refundStatus = pgEnum("refund_status", [
  "requested", // passenger request, awaiting operator
  "approved", // operator approved, about to call Paystack
  "processing", // Paystack accepted, pending
  "processed", // money returned
  "failed",
  "rejected", // operator declined
]);

export const enquiryStatus = pgEnum("enquiry_status", ["new", "contacted", "quoted", "won", "lost"]);

export const adminRole = pgEnum("admin_role", ["owner", "staff"]);

export const otpPurpose = pgEnum("otp_purpose", ["booking_lookup", "admin_login"]);

// ─── Network: cities, terminals, routes ────────────────────────────────────

export const cities = pgTable("cities", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  /** Display order along the corridor (Lagos, Ogbomoso, Ilorin). */
  sortOrder: smallint("sort_order").notNull().default(0),
  ...timestamps,
});

/** A boarding / drop-off point. Address may be null until approved. */
export const terminals = pgTable(
  "terminals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cityId: uuid("city_id")
      .notNull()
      .references(() => cities.id),
    name: text("name").notNull(),
    address: text("address"),
    directions: text("directions"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (t) => [index("terminals_city_idx").on(t.cityId)],
);

/** One direction of travel, e.g. "Lagos → Ilorin". The reverse is its own route. */
export const routes = pgTable("routes", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(), // e.g. LOS-ILR
  name: text("name").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  ...timestamps,
});

export const routeStops = pgTable(
  "route_stops",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    routeId: uuid("route_id")
      .notNull()
      .references(() => routes.id, { onDelete: "cascade" }),
    terminalId: uuid("terminal_id")
      .notNull()
      .references(() => terminals.id),
    seq: smallint("seq").notNull(), // 0-based order along the route
    /** Minutes after the trip's departure that the vehicle is scheduled here. */
    offsetMinutes: integer("offset_minutes").notNull().default(0),
  },
  (t) => [unique("route_stops_route_seq_uq").on(t.routeId, t.seq), unique("route_stops_route_terminal_uq").on(t.routeId, t.terminalId)],
);

// ─── Fleet ─────────────────────────────────────────────────────────────────

export type SeatCell = { label: string; row: number; col: number; kind?: "window" | "aisle" };

export const seatLayouts = pgTable("seat_layouts", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  rows: smallint("rows").notNull(),
  cols: smallint("cols").notNull(),
  /** Bookable seats only; driver and gaps are omitted. */
  seats: jsonb("seats").$type<SeatCell[]>().notNull(),
  ...timestamps,
});

export const vehicles = pgTable("vehicles", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(), // e.g. "UP Minibus 01"
  model: text("model").notNull(),
  plateNumber: text("plate_number").unique(),
  seatLayoutId: uuid("seat_layout_id")
    .notNull()
    .references(() => seatLayouts.id),
  isActive: boolean("is_active").notNull().default(true),
  ...timestamps,
});

// ─── Schedule & fares ──────────────────────────────────────────────────────

export const trips = pgTable(
  "trips",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    routeId: uuid("route_id")
      .notNull()
      .references(() => routes.id),
    vehicleId: uuid("vehicle_id").references(() => vehicles.id),
    seatLayoutId: uuid("seat_layout_id")
      .notNull()
      .references(() => seatLayouts.id),
    departureAt: timestamp("departure_at", { withTimezone: true }).notNull(),
    status: tripStatus("status").notNull().default("scheduled"),
    /** Seat labels the operator has blocked (crew, maintenance, etc). */
    blockedSeats: text("blocked_seats").array().notNull().default(sql`'{}'::text[]`),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [index("trips_route_departure_idx").on(t.routeId, t.departureAt)],
);

/**
 * Price for travelling between two stops on a route. A row with trip_id set
 * overrides the route-level fare for that one trip (e.g. peak departures).
 */
export const fares = pgTable(
  "fares",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    routeId: uuid("route_id")
      .notNull()
      .references(() => routes.id, { onDelete: "cascade" }),
    tripId: uuid("trip_id").references(() => trips.id, { onDelete: "cascade" }),
    fromSeq: smallint("from_seq").notNull(),
    toSeq: smallint("to_seq").notNull(),
    amountKobo: integer("amount_kobo").notNull(),
    ...timestamps,
  },
  (t) => [
    unique("fares_route_trip_leg_uq").on(t.routeId, t.tripId, t.fromSeq, t.toSeq).nullsNotDistinct(),
    check("fares_leg_order_chk", sql`${t.fromSeq} < ${t.toSeq}`),
    check("fares_amount_chk", sql`${t.amountKobo} > 0`),
  ],
);

// ─── Bookings ──────────────────────────────────────────────────────────────

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(), // e.g. EVR-7K3P9Q, shown on ticket
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id),
    fromSeq: smallint("from_seq").notNull(),
    toSeq: smallint("to_seq").notNull(),
    contactEmail: text("contact_email").notNull(),
    contactPhone: text("contact_phone").notNull(),
    status: bookingStatus("status").notNull().default("pending_payment"),
    totalKobo: integer("total_kobo").notNull(),
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
    termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }).notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("bookings_email_idx").on(sql`lower(${t.contactEmail})`),
    index("bookings_trip_idx").on(t.tripId),
    index("bookings_hold_idx").on(t.holdExpiresAt).where(sql`${t.status} = 'pending_payment'`),
    check("bookings_leg_order_chk", sql`${t.fromSeq} < ${t.toSeq}`),
  ],
);

export const bookingSeats = pgTable(
  "booking_seats",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    /** Denormalised from bookings so the exclusion constraint can see them. */
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id),
    fromSeq: smallint("from_seq").notNull(),
    toSeq: smallint("to_seq").notNull(),
    seatLabel: text("seat_label").notNull(),
    /** False once the booking expires or is cancelled, freeing the seat. */
    isActive: boolean("is_active").notNull().default(true),
    passengerName: text("passenger_name").notNull(),
    passengerPhone: text("passenger_phone"),
    emergencyContactPhone: text("emergency_contact_phone").notNull(),
    fareKobo: integer("fare_kobo").notNull(),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("booking_seats_trip_idx").on(t.tripId).where(sql`${t.isActive}`)],
);

// ─── Payments & refunds (Paystack) ─────────────────────────────────────────

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id),
    provider: text("provider").notNull().default("paystack"),
    /** Our transaction reference sent to Paystack; unique per attempt. */
    reference: text("reference").notNull().unique(),
    accessCode: text("access_code"),
    amountKobo: integer("amount_kobo").notNull(),
    currency: text("currency").notNull().default("NGN"),
    status: paymentStatus("status").notNull().default("initialized"),
    channel: text("channel"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    providerResponse: jsonb("provider_response"),
    ...timestamps,
  },
  (t) => [index("payments_booking_idx").on(t.bookingId)],
);

export const refunds = pgTable(
  "refunds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id),
    amountKobo: integer("amount_kobo").notNull(),
    status: refundStatus("status").notNull().default("requested"),
    passengerReason: text("passenger_reason"),
    operatorNote: text("operator_note"),
    decidedByAdminId: uuid("decided_by_admin_id").references(() => adminUsers.id),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    providerRefundId: text("provider_refund_id"),
    providerResponse: jsonb("provider_response"),
    ...timestamps,
  },
  (t) => [index("refunds_status_idx").on(t.status)],
);

/** Raw inbound webhooks, for idempotency and audit. */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    event: text("event").notNull(),
    /** Hash of the raw body; the same delivery is processed once. */
    dedupeKey: text("dedupe_key").notNull(),
    payload: jsonb("payload").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    error: text("error"),
  },
  (t) => [unique("webhook_events_dedupe_uq").on(t.provider, t.dedupeKey)],
);

// ─── Group / charter enquiries ─────────────────────────────────────────────

export const groupEnquiries = pgTable(
  "group_enquiries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(), // e.g. GRP-4F8A2C
    contactName: text("contact_name").notNull(),
    organisation: text("organisation"),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    fromCityId: uuid("from_city_id").references(() => cities.id),
    toCityId: uuid("to_city_id").references(() => cities.id),
    travelDate: date("travel_date"),
    returnDate: date("return_date"),
    passengers: integer("passengers").notNull(),
    tripPurpose: text("trip_purpose"),
    notes: text("notes"),
    status: enquiryStatus("status").notNull().default("new"),
    assignedAdminId: uuid("assigned_admin_id").references(() => adminUsers.id),
    ...timestamps,
  },
  (t) => [index("group_enquiries_status_idx").on(t.status)],
);

// ─── Auth: admins, one-time codes, sessions ────────────────────────────────

/** Admins sign in with a one-time code emailed via Resend; no passwords stored. */
export const adminUsers = pgTable("admin_users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(), // stored lowercase
  name: text("name").notNull(),
  role: adminRole("role").notNull().default("staff"),
  isActive: boolean("is_active").notNull().default(true),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  ...timestamps,
});

export const oneTimeCodes = pgTable(
  "one_time_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(), // stored lowercase
    purpose: otpPurpose("purpose").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: smallint("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("one_time_codes_lookup_idx").on(t.email, t.purpose, t.createdAt)],
);

/**
 * Cookie sessions. kind=admin sessions carry admin_user_id; kind=passenger
 * sessions only prove ownership of an email address (for "My bookings").
 */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull(),
    kind: text("kind", { enum: ["admin", "passenger"] }).notNull(),
    email: text("email").notNull(),
    adminUserId: uuid("admin_user_id").references(() => adminUsers.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sessions_token_hash_uq").on(t.tokenHash)],
);

// ─── Relations (for the query builder) ─────────────────────────────────────

export const citiesRelations = relations(cities, ({ many }) => ({ terminals: many(terminals) }));

export const terminalsRelations = relations(terminals, ({ one }) => ({
  city: one(cities, { fields: [terminals.cityId], references: [cities.id] }),
}));

export const routesRelations = relations(routes, ({ many }) => ({
  stops: many(routeStops),
  trips: many(trips),
  fares: many(fares),
}));

export const routeStopsRelations = relations(routeStops, ({ one }) => ({
  route: one(routes, { fields: [routeStops.routeId], references: [routes.id] }),
  terminal: one(terminals, { fields: [routeStops.terminalId], references: [terminals.id] }),
}));

export const vehiclesRelations = relations(vehicles, ({ one }) => ({
  seatLayout: one(seatLayouts, { fields: [vehicles.seatLayoutId], references: [seatLayouts.id] }),
}));

export const tripsRelations = relations(trips, ({ one, many }) => ({
  route: one(routes, { fields: [trips.routeId], references: [routes.id] }),
  vehicle: one(vehicles, { fields: [trips.vehicleId], references: [vehicles.id] }),
  seatLayout: one(seatLayouts, { fields: [trips.seatLayoutId], references: [seatLayouts.id] }),
  bookings: many(bookings),
  fareOverrides: many(fares),
}));

export const faresRelations = relations(fares, ({ one }) => ({
  route: one(routes, { fields: [fares.routeId], references: [routes.id] }),
  trip: one(trips, { fields: [fares.tripId], references: [trips.id] }),
}));

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  trip: one(trips, { fields: [bookings.tripId], references: [trips.id] }),
  seats: many(bookingSeats),
  payments: many(payments),
  refunds: many(refunds),
}));

export const bookingSeatsRelations = relations(bookingSeats, ({ one }) => ({
  booking: one(bookings, { fields: [bookingSeats.bookingId], references: [bookings.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  booking: one(bookings, { fields: [payments.bookingId], references: [bookings.id] }),
}));

export const refundsRelations = relations(refunds, ({ one }) => ({
  booking: one(bookings, { fields: [refunds.bookingId], references: [bookings.id] }),
  payment: one(payments, { fields: [refunds.paymentId], references: [payments.id] }),
  decidedBy: one(adminUsers, { fields: [refunds.decidedByAdminId], references: [adminUsers.id] }),
}));
