import "server-only";
import { asc, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import type { SeatCell } from "@/db/schema";

/** Departures closer than this are no longer sold online. */
export const SALES_CUTOFF_MINUTES = 30;
export const MAX_PASSENGERS = 4;

// ─── Cities (rarely change; cached) ────────────────────────────────────────

export type City = { slug: string; name: string };

export async function getCities(): Promise<City[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("cities");
  return db
    .select({ slug: schema.cities.slug, name: schema.cities.name })
    .from(schema.cities)
    .orderBy(asc(schema.cities.sortOrder), asc(schema.cities.name));
}

// ─── Search input ──────────────────────────────────────────────────────────

const slug = z.string().regex(/^[a-z0-9-]{1,40}$/);

export const searchSchema = z
  .object({
    from: slug,
    to: slug,
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    passengers: z.coerce.number().int().min(1).max(MAX_PASSENGERS).default(1),
  })
  .refine((v) => v.from !== v.to, { message: "Choose two different cities", path: ["to"] });

export type SearchInput = z.infer<typeof searchSchema>;

type RawParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseSearch(params: RawParams) {
  return searchSchema.safeParse({
    from: first(params.from),
    to: first(params.to),
    date: first(params.date),
    passengers: first(params.passengers) ?? 1,
  });
}

// ─── Availability ──────────────────────────────────────────────────────────

/**
 * A seat counts as taken for a leg if an active seat on the same trip covers
 * an overlapping stop range and its booking is paid, awaiting a cancellation
 * decision, or still inside its payment hold.
 */
const seatIsTaken = (tripId: unknown, seatLabel: unknown, fromSeq: unknown, toSeq: unknown) => sql`
  EXISTS (
    SELECT 1 FROM booking_seats bs
    JOIN bookings b ON b.id = bs.booking_id
    WHERE bs.trip_id = ${tripId}
      AND bs.seat_label = ${seatLabel}
      AND bs.is_active
      AND int4range(bs.from_seq, bs.to_seq) && int4range(${fromSeq}, ${toSeq})
      AND (
        b.status IN ('confirmed', 'cancellation_requested')
        OR (b.status = 'pending_payment' AND b.hold_expires_at > now())
      )
  )`;

export type TripOption = {
  tripId: string;
  routeName: string;
  fromSeq: number;
  toSeq: number;
  fromCity: string;
  toCity: string;
  fromTerminal: string;
  fromAddress: string | null;
  toTerminal: string;
  toAddress: string | null;
  via: string[];
  departAt: Date;
  arriveAt: Date;
  fareKobo: number;
  seatsLeft: number;
  totalSeats: number;
};

type TripRow = {
  trip_id: string;
  route_name: string;
  from_seq: number;
  to_seq: number;
  from_city: string;
  to_city: string;
  from_terminal: string;
  from_address: string | null;
  to_terminal: string;
  to_address: string | null;
  via: string[] | null;
  depart_at: string;
  arrive_at: string;
  fare_kobo: number;
  seats_left: string | number;
  total_seats: string | number;
};

function tripQuery(filter: { from: string; to: string; date?: string; tripId?: string }) {
  return sql`
    WITH legs AS (
      SELECT r.id AS route_id, r.name AS route_name,
             f.seq AS from_seq, t.seq AS to_seq,
             f.offset_minutes AS from_offset, t.offset_minutes AS to_offset,
             fc.name AS from_city, tc.name AS to_city,
             ft.name AS from_terminal, ft.address AS from_address,
             tt.name AS to_terminal, tt.address AS to_address
      FROM routes r
      JOIN route_stops f ON f.route_id = r.id
      JOIN terminals ft ON ft.id = f.terminal_id
      JOIN cities fc ON fc.id = ft.city_id AND fc.slug = ${filter.from}
      JOIN route_stops t ON t.route_id = r.id
      JOIN terminals tt ON tt.id = t.terminal_id
      JOIN cities tc ON tc.id = tt.city_id AND tc.slug = ${filter.to}
      WHERE r.is_active AND f.seq < t.seq
    ),
    options AS (
      SELECT tr.id AS trip_id, tr.seat_layout_id, tr.blocked_seats, l.*,
             tr.departure_at + make_interval(mins => l.from_offset) AS depart_at,
             tr.departure_at + make_interval(mins => l.to_offset) AS arrive_at,
             COALESCE(
               (SELECT amount_kobo FROM fares x WHERE x.route_id = l.route_id AND x.trip_id = tr.id
                  AND x.from_seq = l.from_seq AND x.to_seq = l.to_seq),
               (SELECT amount_kobo FROM fares x WHERE x.route_id = l.route_id AND x.trip_id IS NULL
                  AND x.from_seq = l.from_seq AND x.to_seq = l.to_seq)
             ) AS fare_kobo
      FROM legs l
      JOIN trips tr ON tr.route_id = l.route_id
      WHERE tr.status = 'scheduled'
        ${filter.tripId ? sql`AND tr.id = ${filter.tripId}` : sql``}
        ${
          filter.date
            ? sql`AND ((tr.departure_at + make_interval(mins => l.from_offset)) AT TIME ZONE 'Africa/Lagos')::date = ${filter.date}::date`
            : sql``
        }
    )
    SELECT o.trip_id, o.route_name, o.from_seq, o.to_seq, o.from_city, o.to_city,
           o.from_terminal, o.from_address, o.to_terminal, o.to_address,
           o.depart_at, o.arrive_at, o.fare_kobo,
           (SELECT array_agg(c.name ORDER BY rs.seq)
              FROM route_stops rs JOIN terminals te ON te.id = rs.terminal_id JOIN cities c ON c.id = te.city_id
              WHERE rs.route_id = o.route_id AND rs.seq > o.from_seq AND rs.seq < o.to_seq) AS via,
           jsonb_array_length(sl.seats) AS total_seats,
           (SELECT count(*) FROM jsonb_array_elements(sl.seats) s
              WHERE NOT (s->>'label' = ANY (o.blocked_seats))
                AND NOT ${seatIsTaken(sql`o.trip_id`, sql`s->>'label'`, sql`o.from_seq`, sql`o.to_seq`)}
           ) AS seats_left
    FROM options o
    JOIN seat_layouts sl ON sl.id = o.seat_layout_id
    WHERE o.fare_kobo IS NOT NULL
      AND o.depart_at > now() + make_interval(mins => ${SALES_CUTOFF_MINUTES})
    ORDER BY o.depart_at`;
}

function toOption(r: TripRow): TripOption {
  return {
    tripId: r.trip_id,
    routeName: r.route_name,
    fromSeq: Number(r.from_seq),
    toSeq: Number(r.to_seq),
    fromCity: r.from_city,
    toCity: r.to_city,
    fromTerminal: r.from_terminal,
    fromAddress: r.from_address,
    toTerminal: r.to_terminal,
    toAddress: r.to_address,
    via: r.via ?? [],
    departAt: new Date(r.depart_at),
    arriveAt: new Date(r.arrive_at),
    fareKobo: Number(r.fare_kobo),
    seatsLeft: Number(r.seats_left),
    totalSeats: Number(r.total_seats),
  };
}

/** Bookable departures for a leg on a given WAT calendar date. */
export async function searchTrips(input: SearchInput): Promise<TripOption[]> {
  const res = await db.execute<TripRow>(tripQuery(input));
  return res.rows.map(toOption);
}

// ─── Seat map for one trip + leg ───────────────────────────────────────────

export type SeatState = SeatCell & { status: "available" | "taken" };

export type SeatMap = {
  trip: TripOption;
  rows: number;
  cols: number;
  seats: SeatState[];
};

export async function getSeatMap(tripId: string, from: string, to: string): Promise<SeatMap | null> {
  if (!z.string().uuid().safeParse(tripId).success) return null;

  const res = await db.execute<TripRow>(tripQuery({ from, to, tripId }));
  const row = res.rows[0];
  if (!row) return null;
  const trip = toOption(row);

  const layout = await db.execute<{ rows: number; cols: number; seats: SeatCell[]; blocked: string[] }>(sql`
    SELECT sl.rows, sl.cols, sl.seats, tr.blocked_seats AS blocked
    FROM trips tr JOIN seat_layouts sl ON sl.id = tr.seat_layout_id
    WHERE tr.id = ${tripId}`);
  const l = layout.rows[0];

  const taken = await db.execute<{ label: string }>(sql`
    SELECT s->>'label' AS label
    FROM trips tr JOIN seat_layouts sl ON sl.id = tr.seat_layout_id,
         jsonb_array_elements(sl.seats) s
    WHERE tr.id = ${tripId}
      AND ${seatIsTaken(sql`tr.id`, sql`s->>'label'`, trip.fromSeq, trip.toSeq)}`);
  const takenSet = new Set([...taken.rows.map((r) => r.label), ...l.blocked]);

  return {
    trip,
    rows: Number(l.rows),
    cols: Number(l.cols),
    seats: l.seats.map((s) => ({ ...s, status: takenSet.has(s.label) ? "taken" : "available" })),
  };
}
