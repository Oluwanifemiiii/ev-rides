import "server-only";
import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "./schema";

// Node < 22 has no global WebSocket; the Neon driver needs one for
// transactions (seat holds rely on them).
if (typeof WebSocket === "undefined") neonConfig.webSocketConstructor = ws;

const globalForDb = globalThis as unknown as { pool?: unknown };

// Reuse the pool across dev hot reloads, but only if it's an instance of the
// *current* Pool class; otherwise Drizzle can't pin transactions to one
// connection (see serverExternalPackages in next.config.ts).
const pool = globalForDb.pool instanceof Pool ? globalForDb.pool : new Pool({ connectionString: process.env.DATABASE_URL });
if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;

export const db = drizzle({ client: pool, schema });
export type Db = typeof db;
export { schema };

/** True when transactions will be pinned to a single connection. */
export const transactionsArePinned = () => db.$client instanceof Pool;
