/**
 * Seeds the corridor, fleet and two weeks of sample departures.
 *
 * Fares, times and terminals are PLACEHOLDERS carried over from the ChatGPT
 * preview (₦22,000 / ₦23,000 Lagos→Ilorin, 07:00 and 13:00 WAT). Replace them
 * from the admin dashboard once the operator confirms real values.
 *
 *   npm run db:seed
 *   SEED_ADMIN_EMAIL=you@example.com npm run db:seed   # also creates an owner admin
 */
import { config } from "dotenv";
config({ path: process.env.ENV_FILE ?? ".env.local" });

import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as s from "../src/db/schema";

if (typeof WebSocket === "undefined") neonConfig.webSocketConstructor = ws;

const pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL });
const db = drizzle({ client: pool, schema: s });

const naira = (n: number) => n * 100;
const DAYS = 14;
const DEPARTURES_WAT = ["07:00", "13:00"];

/** 13 passenger seats: 2 + aisle + 1 across four rows, then one rear seat. */
function minibusLayout(): s.SeatCell[] {
  const seats: s.SeatCell[] = [];
  let n = 1;
  for (let row = 0; row < 4; row++) {
    for (const col of [0, 1, 3]) {
      seats.push({ label: String(n++), row, col, kind: col === 1 ? "aisle" : "window" });
    }
  }
  seats.push({ label: String(n), row: 4, col: 0, kind: "window" });
  return seats;
}

async function main() {
  const existing = await db.select({ id: s.cities.id }).from(s.cities).limit(1);
  if (existing.length) {
    console.log("Database already seeded; skipping. (Reset the Neon branch to reseed.)");
    return;
  }

  await db.transaction(async (tx) => {
    const [lagos, ogbomoso, ilorin] = await tx
      .insert(s.cities)
      .values([
        { name: "Lagos", slug: "lagos", sortOrder: 0 },
        { name: "Ogbomoso", slug: "ogbomoso", sortOrder: 1 },
        { name: "Ilorin", slug: "ilorin", sortOrder: 2 },
      ])
      .returning();

    const [tLagos, tOgbomoso, tIlorin] = await tx
      .insert(s.terminals)
      .values([
        { cityId: lagos.id, name: "Lagos designated terminal" },
        { cityId: ogbomoso.id, name: "Ogbomoso designated terminal" },
        { cityId: ilorin.id, name: "Ilorin designated terminal" },
      ])
      .returning();

    const [layout] = await tx
      .insert(s.seatLayouts)
      .values({ name: "UP Minibus · 13 seats", rows: 5, cols: 4, seats: minibusLayout() })
      .returning();

    await tx.insert(s.vehicles).values([
      { name: "UP Minibus 01", model: "UP Minibus", seatLayoutId: layout.id },
      { name: "UP Minibus 02", model: "UP Minibus", seatLayoutId: layout.id },
    ]);

    // Offsets are placeholders: journey duration isn't published yet.
    const corridor = [
      { code: "LOS-ILR", name: "Lagos → Ilorin", stops: [tLagos, tOgbomoso, tIlorin] },
      { code: "ILR-LOS", name: "Ilorin → Lagos", stops: [tIlorin, tOgbomoso, tLagos] },
    ];
    const offsets = [0, 240, 330];
    // [fromSeq, toSeq, naira] — leg fares are the same in both directions.
    const legFares: Array<[number, number, number]> = [
      [0, 1, 15000],
      [1, 2, 8000],
      [0, 2, 22000],
    ];

    for (const r of corridor) {
      const [route] = await tx.insert(s.routes).values({ code: r.code, name: r.name }).returning();

      await tx.insert(s.routeStops).values(
        r.stops.map((t, seq) => ({ routeId: route.id, terminalId: t.id, seq, offsetMinutes: offsets[seq] })),
      );

      await tx
        .insert(s.fares)
        .values(legFares.map(([fromSeq, toSeq, n]) => ({ routeId: route.id, fromSeq, toSeq, amountKobo: naira(n) })));

      const today = new Date();
      for (let d = 1; d <= DAYS; d++) {
        const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + d));
        const ymd = day.toISOString().slice(0, 10);
        for (const hhmm of DEPARTURES_WAT) {
          const [trip] = await tx
            .insert(s.trips)
            .values({
              routeId: route.id,
              seatLayoutId: layout.id,
              departureAt: new Date(`${ymd}T${hhmm}:00+01:00`), // WAT = UTC+1
            })
            .returning();

          // The preview priced the afternoon departure at ₦23,000.
          if (hhmm === "13:00") {
            await tx.insert(s.fares).values({ routeId: route.id, tripId: trip.id, fromSeq: 0, toSeq: 2, amountKobo: naira(23000) });
          }
        }
      }
    }

    const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
    if (adminEmail) {
      await tx.insert(s.adminUsers).values({ email: adminEmail, name: "Owner", role: "owner" });
    }
  });

  console.log(`Seeded 3 cities, 2 routes, ${DAYS * DEPARTURES_WAT.length * 2} trips.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
