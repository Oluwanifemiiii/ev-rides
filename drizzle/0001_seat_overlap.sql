-- A seat on a trip can't be held/booked twice for overlapping legs.
-- int4range(from_seq, to_seq) is half-open, so Lagos→Ogbomoso [0,1) and
-- Ogbomoso→Ilorin [1,2) don't conflict, but Lagos→Ilorin [0,2) conflicts with both.
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "booking_seats"
  ADD CONSTRAINT "booking_seats_no_overlap"
  EXCLUDE USING gist (
    "trip_id" WITH =,
    "seat_label" WITH =,
    int4range("from_seq", "to_seq") WITH &&
  ) WHERE ("is_active");--> statement-breakpoint
ALTER TABLE "booking_seats"
  ADD CONSTRAINT "booking_seats_leg_order_chk" CHECK ("from_seq" < "to_seq");
