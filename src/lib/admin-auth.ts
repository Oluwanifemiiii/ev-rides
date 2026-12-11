import "server-only";
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { db, schema } from "@/db";
import { emailEnabled, sendEmail } from "./email";
import { requireEnv } from "./env";

const COOKIE = "evr_admin";
const SESSION_HOURS = 12;
const CODE_MINUTES = 10;
const MAX_CODES_PER_15_MIN = 3;
const MAX_ATTEMPTS = 5;

const normalise = (email: string) => email.trim().toLowerCase();
const hashCode = (email: string, code: string) =>
  createHmac("sha256", requireEnv("SESSION_SECRET")).update(`admin_login:${email}:${code}`).digest("hex");
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export type Admin = typeof schema.adminUsers.$inferSelect;

/**
 * Emails a 6-digit sign-in code if the address belongs to an active admin.
 * Always resolves the same way so the form can't be used to find staff emails.
 */
export async function requestAdminCode(rawEmail: string): Promise<void> {
  const email = normalise(rawEmail);
  const [admin] = await db
    .select()
    .from(schema.adminUsers)
    .where(and(eq(schema.adminUsers.email, email), eq(schema.adminUsers.isActive, true)));
  if (!admin) return;

  const [{ recent }] = await db
    .select({ recent: sql<number>`count(*)::int` })
    .from(schema.oneTimeCodes)
    .where(
      and(
        eq(schema.oneTimeCodes.email, email),
        eq(schema.oneTimeCodes.purpose, "admin_login"),
        gt(schema.oneTimeCodes.createdAt, sql`now() - interval '15 minutes'`),
      ),
    );
  if (recent >= MAX_CODES_PER_15_MIN) return;

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(schema.oneTimeCodes).values({
    email,
    purpose: "admin_login",
    codeHash: hashCode(email, code),
    expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000),
  });

  if (emailEnabled()) {
    await sendEmail({
      to: email,
      subject: `${code} is your EV Rides admin sign-in code`,
      text: `Your EV Rides admin sign-in code is ${code}.\n\nIt expires in ${CODE_MINUTES} minutes. If you didn't request it, you can ignore this email.`,
    });
  } else if (process.env.NODE_ENV !== "production") {
    console.info(`\n[dev] Admin sign-in code for ${email}: ${code}\n`);
  } else {
    throw new Error("RESEND_API_KEY is required to send admin sign-in codes.");
  }
}

/** Checks a code and, if valid, starts an admin session cookie. */
export async function verifyAdminCode(rawEmail: string, code: string): Promise<boolean> {
  const email = normalise(rawEmail);
  if (!/^\d{6}$/.test(code)) return false;

  const [otp] = await db
    .select()
    .from(schema.oneTimeCodes)
    .where(
      and(
        eq(schema.oneTimeCodes.email, email),
        eq(schema.oneTimeCodes.purpose, "admin_login"),
        isNull(schema.oneTimeCodes.consumedAt),
        gt(schema.oneTimeCodes.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(schema.oneTimeCodes.createdAt))
    .limit(1);
  if (!otp || otp.attempts >= MAX_ATTEMPTS) return false;

  const a = Buffer.from(otp.codeHash, "hex");
  const b = Buffer.from(hashCode(email, code), "hex");
  if (!timingSafeEqual(a, b)) {
    await db.update(schema.oneTimeCodes).set({ attempts: otp.attempts + 1 }).where(eq(schema.oneTimeCodes.id, otp.id));
    return false;
  }

  const [admin] = await db
    .select()
    .from(schema.adminUsers)
    .where(and(eq(schema.adminUsers.email, email), eq(schema.adminUsers.isActive, true)));
  if (!admin) return false;

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3_600_000);
  await db.transaction(async (tx) => {
    await tx.update(schema.oneTimeCodes).set({ consumedAt: new Date() }).where(eq(schema.oneTimeCodes.id, otp.id));
    await tx.insert(schema.sessions).values({ tokenHash: hashToken(token), kind: "admin", email, adminUserId: admin.id, expiresAt });
    await tx.update(schema.adminUsers).set({ lastLoginAt: new Date() }).where(eq(schema.adminUsers.id, admin.id));
  });

  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return true;
}

/** The signed-in admin, or null. Reads cookies, so call inside <Suspense>. */
export async function getAdmin(): Promise<Admin | null> {
  // Admin pages are always rendered per request (they read the clock and live data).
  await connection();
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await db
    .select({ admin: schema.adminUsers })
    .from(schema.sessions)
    .innerJoin(schema.adminUsers, eq(schema.adminUsers.id, schema.sessions.adminUserId))
    .where(
      and(
        eq(schema.sessions.tokenHash, hashToken(token)),
        eq(schema.sessions.kind, "admin"),
        gt(schema.sessions.expiresAt, sql`now()`),
        eq(schema.adminUsers.isActive, true),
      ),
    );
  return row?.admin ?? null;
}

/** Use at the top of every admin page and server action. */
export async function requireAdmin(): Promise<Admin> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

export async function requireOwner(): Promise<Admin> {
  const admin = await requireAdmin();
  if (admin.role !== "owner") redirect("/admin");
  return admin;
}

export async function signOutAdmin() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, hashToken(token)));
  store.delete(COOKIE);
}
