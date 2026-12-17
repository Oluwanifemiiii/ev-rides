/**
 * Adds sample departures for the coming days, on the same pattern as the
 * seed: 07:00 and 13:00 WAT each way, with the 13:00 Lagos↔Ilorin fare at
 * ₦23,000. Safe to re-run: departures that already exist are skipped.
 *
 *   npm run trips:extend               # next 30 days, database in .env.local
 *   npm run trips:extend -- 45         # next 45 days
 *   ENV_FILE=.env.demo npm run trips:extend
 */
import { config } from "dotenv";
config({ path: process.env.ENV_FILE ?? ".env.local" });

import { neonConfig, Pool } from "@neondatabase/serverless";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as s from "../src/db/schema";

if (typeof WebSocket === "undefined") neonConfig.webSocketConstructor = ws;

const pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL });
const db = drizzle({ client: pool, schema: s });

const DAYS = Number(process.argv[2] ?? 30);
const DEPARTURES_WAT = ["07:00", "13:00"];
const AFTERNOON_FULL_ROUTE_KOBO = 23000 * 100;

async function main() {
  if (!Number.isInteger(DAYS) || DAYS < 1 || DAYS > 120) throw new Error("Days must be a whole number from 1 to 120.");

  const routes = await db.select().from(s.routes);
  const [layout] = await db.select().from(s.seatLayouts).limit(1);
  if (!routes.length || !layout) throw new Error("No routes or seat layout found. Run npm run db:seed first.");

  let added = 0;
  await db.transaction(async (tx) => {
    for (const route of routes) {
      const stops = await tx.select({ seq: s.routeStops.seq }).from(s.routeStops).where(eq(s.routeStops.routeId, route.id));
      const lastSeq = Math.max(...stops.map((x) => x.seq));

      const today = new Date();
      for (let d = 1; d <= DAYS; d++) {
        const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + d));
        const ymd = day.toISOString().slice(0, 10);
        for (const hhmm of DEPARTURES_WAT) {
          const departureAt = new Date(`${ymd}T${hhmm}:00+01:00`); // WAT = UTC+1
          const exists = await tx
            .select({ id: s.trips.id })
            .from(s.trips)
            .where(and(eq(s.trips.routeId, route.id), eq(s.trips.departureAt, departureAt)))
            .limit(1);
          if (exists.length) continue;

          const [trip] = await tx
            .insert(s.trips)
            .values({ routeId: route.id, seatLayoutId: layout.id, departureAt })
            .returning();
          added++;

          if (hhmm === "13:00") {
            await tx
              .insert(s.fares)
              .values({ routeId: route.id, tripId: trip.id, fromSeq: 0, toSeq: lastSeq, amountKobo: AFTERNOON_FULL_ROUTE_KOBO });
          }
        }
      }
    }
  });

  console.log(`Added ${added} departures (next ${DAYS} days, ${routes.length} routes).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
