/**
 * Adds (or reactivates) an admin user.
 *
 *   npm run admin:add -- someone@example.com "Their Name" owner
 *   npm run admin:add -- staff@example.com "Desk Staff"          # role defaults to staff
 */
import { config } from "dotenv";
config({ path: process.env.ENV_FILE ?? ".env.local" });

import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as s from "../src/db/schema";

if (typeof WebSocket === "undefined") neonConfig.webSocketConstructor = ws;

const [rawEmail, name, role = "staff"] = process.argv.slice(2);
const email = rawEmail?.trim().toLowerCase();

if (!email || !email.includes("@") || !name || !["owner", "staff"].includes(role)) {
  console.error('Usage: npm run admin:add -- <email> "<name>" [owner|staff]');
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL });
const db = drizzle({ client: pool, schema: s });

await db
  .insert(s.adminUsers)
  .values({ email, name, role: role as "owner" | "staff" })
  .onConflictDoUpdate({ target: s.adminUsers.email, set: { name, role: role as "owner" | "staff", isActive: true } });

console.log(`Admin ready: ${email} (${role}). Sign in at /admin/login.`);
await pool.end();
