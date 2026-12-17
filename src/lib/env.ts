import "server-only";
import { z } from "zod";

/**
 * Server-side environment, validated on first use. Paystack and Resend keys
 * are optional at boot so the site runs before they're configured; the
 * helpers that need them throw a clear error instead.
 */
const schema = z.object({
  DATABASE_URL: z.string().url(),
  PAYSTACK_SECRET_KEY: z.string().startsWith("sk_").optional().or(z.literal("")),
  RESEND_API_KEY: z.string().startsWith("re_").optional().or(z.literal("")),
  EMAIL_FROM: z.string().min(3).default("EV Rides <onboarding@resend.dev>"),
  OPERATIONS_EMAIL: z.string().email().optional().or(z.literal("")),
  APP_URL: z.string().url().default("http://localhost:3000"),
  SESSION_SECRET: z.string().min(32),
});

let cached: z.infer<typeof schema> | undefined;

export function env() {
  cached ??= schema.parse(process.env);
  return cached;
}

/** True while payments run on Paystack test keys (or the local mock). */
export function isDemoMode() {
  const key = env().PAYSTACK_SECRET_KEY;
  return !key || key.startsWith("sk_test_");
}

export function requireEnv<K extends keyof z.infer<typeof schema>>(key: K): NonNullable<z.infer<typeof schema>[K]> {
  const value = env()[key];
  if (!value) throw new Error(`${key} is not set. Add it to .env.local (see .env.example).`);
  return value as NonNullable<z.infer<typeof schema>[K]>;
}
