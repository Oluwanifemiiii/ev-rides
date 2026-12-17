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
| `npm run trips:extend -- 30` | Add sample departures for the next N days (skips existing ones) |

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

All money is stored in **kobo**.

## Deploying to Vercel

1. Import the repo into Vercel. Build settings are the Next.js defaults;
   `vercel.json` sets the region (`fra1`, closest to the Neon database) and
   the cron job.
2. Add the environment variables from `.env.example` under Project →
   Settings → Environment Variables. Set `APP_URL` to the deployment's
   address (e.g. `https://ev-rides.vercel.app`): payment redirects, emailed
   ticket links and the printed ticket all use it.
3. In Paystack (Test mode for the demo), set the webhook URL to
   `{APP_URL}/api/webhooks/paystack`.
4. Create an admin on the database the deployment uses:
   `ENV_FILE=.env.demo npm run admin:add -- you@example.com "Your Name" owner`.

**Demo mode.** While `PAYSTACK_SECRET_KEY` is a test key (`sk_test_…`), every
public page shows a "Demo site" banner, tickets and ticket emails are marked
not valid for travel, and pages are hidden from search engines. Switching to
live keys turns all of this off automatically.

**Demo database.** The demo uses the Neon branch `demo`, a copy of `main`, so
test bookings never mix with real data. Its connection strings are in
`.env.demo` (git-ignored). The scripts read `.env.local` by default; prefix
them with `ENV_FILE=.env.demo` to target the demo branch instead.

**Cron.** `/api/cron/expire-holds` runs daily at 03:00 UTC, which is the most
often Vercel's Hobby plan allows. On Pro you can make it hourly
(`0 * * * *`). It's housekeeping only: lapsed holds are ignored by
availability checks either way.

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
