# EV Rides

Intercity electric minibus booking for the Lagos – Ogbomoso – Ilorin corridor,
operated by EV Mass Transit Solutions Limited.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind 4 · Drizzle ORM ·
Neon Postgres · Paystack · Resend · Vercel

## Getting started

```bash
cp .env.example .env.local   # then fill in values
npm install
npm run db:migrate           # apply migrations to Neon
npm run db:seed              # corridor, fleet, 14 days of sample trips
npm run dev
```

`SEED_ADMIN_EMAIL=you@example.com npm run db:seed` also creates an owner admin
(admins sign in with a one-time code emailed by Resend; no passwords).

## Scripts

| Script | What it does |
|---|---|
| `npm run db:generate` | Create a migration from changes in `src/db/schema.ts` |
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:seed` | Seed placeholder data (skips if already seeded) |
| `npm run db:studio` | Browse the database in Drizzle Studio |

## How booking works

- A **route** is one direction (e.g. `LOS-ILR`) with ordered **stops**. Passengers
  can book any leg (`from_seq` → `to_seq`), so a seat sold Lagos→Ogbomoso is
  still sellable Ogbomoso→Ilorin.
- **Fares** are per leg on a route; a fare row with `trip_id` overrides it for
  one departure.
- **Seat holds:** checkout creates a `pending_payment` booking with
  `hold_expires_at`. Postgres enforces no overlapping active seats per trip with
  an exclusion constraint (`booking_seats_no_overlap`), so two people can never
  hold the same seat for overlapping legs.
- **Payment:** Paystack checkout. Bookings are confirmed only by the signed
  webhook at `/api/webhooks/paystack` (or a server-side verify), never by the
  browser redirect.
  - Holds last 15 minutes. If the passenger closes Paystack, `/checkout/payment`
    lets them retry with a fresh transaction while the hold is valid.
  - Confirmation is idempotent (webhook, return page and retries can all fire).
  - A payment with the wrong amount, or one that arrives after the hold
    expired *and* the seat was resold, is never silently accepted: the booking
    goes to "under review" and a refund request is created for an operator.
  - **No Paystack key in development?** Checkout uses a local mock at
    `/dev/mock-pay` (success / decline / abandon). Production refuses to run
    without `PAYSTACK_SECRET_KEY`.
- **Tickets** live at `/tickets/EVR-XXXXXX?sig=…`, signed with `SESSION_SECRET`,
  and are emailed via Resend when `RESEND_API_KEY` is set.

### Paystack setup

1. Dashboard → Settings → API Keys & Webhooks: copy the **test** secret key
   into `PAYSTACK_SECRET_KEY`.
2. Set the webhook URL to `{APP_URL}/api/webhooks/paystack`. Paystack can't
   reach `localhost`, so test webhooks on a Vercel preview deployment (or via
   a tunnel). The return page also verifies each payment, so local checkout
   still completes without webhooks.

### Database driver note

`next.config.ts` lists the Neon driver and Drizzle in `serverExternalPackages`.
Don't remove it: when Next bundles them, Drizzle's `instanceof Pool` check
fails and transactions are no longer pinned to one connection, which breaks
seat holds under concurrency.
- **Cancellations** are requested by the passenger and approved by an operator
  in admin, which triggers the Paystack refund.
- **My bookings:** guest lookup via a one-time code emailed to the booking email.

All money is stored in **kobo**.

## Placeholder data to replace before launch

Fares, departure times, journey offsets, terminal names/addresses and the
13-seat layout come from the ChatGPT preview and are **not confirmed** by the
operator.

## Admin panel (`/admin`)

Create the first owner, then sign in at `/admin/login` with a 6-digit code
sent by email (no passwords). Without `RESEND_API_KEY`, development prints the
code in the dev server log; production refuses to run without the key.

```bash
npm run admin:add -- owner@example.com "Their Name" owner
```

- **Dashboard:** today's departures, takings, refunds and enquiries waiting.
- **Trips & manifests:** add departures in bulk, passenger lists by boarding
  stop with check-in, printable manifest, block seats, assign vehicles, change
  status. Cancelling a trip creates a full refund request per paid booking.
- **Bookings:** search by reference, email, phone or name; re-send or copy the
  ticket link; cancel with a full or partial refund, or without a refund.
- **Refunds:** every refund is approved here. Approving releases the seats and
  sends the refund through Paystack; `refund.*` webhooks mark it processed.
  Declining keeps the booking if it still holds its seats.
- **Group enquiries, Routes & fares** (fares, terminal addresses, vehicles) and
  **Staff** (owners only).
