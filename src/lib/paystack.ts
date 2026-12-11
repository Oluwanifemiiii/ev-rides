import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { requireEnv } from "./env";

/**
 * Thin Paystack REST client. Docs: https://paystack.com/docs/api/
 * Amounts are in kobo. A booking is only confirmed from a verified webhook
 * (or an explicit server-side verify call), never from the browser redirect.
 */

const BASE = "https://api.paystack.co";

/**
 * "paystack" when a secret key is configured. Without one, development uses a
 * local mock checkout (/dev/mock-pay) so the flow can be exercised end to end;
 * production refuses to take bookings rather than silently mocking.
 */
export function paymentsMode(): "paystack" | "mock" {
  if (process.env.PAYSTACK_SECRET_KEY) return "paystack";
  if (process.env.NODE_ENV !== "production") return "mock";
  throw new Error("PAYSTACK_SECRET_KEY is not set.");
}

type PaystackEnvelope<T> = { status: boolean; message: string; data: T };

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${requireEnv("PAYSTACK_SECRET_KEY")}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    cache: "no-store",
  });
  const body = (await res.json()) as PaystackEnvelope<T>;
  if (!res.ok || !body.status) {
    throw new Error(`Paystack ${path} failed (${res.status}): ${body.message}`);
  }
  return body.data;
}

export type InitializeResult = { authorization_url: string; access_code: string; reference: string };

export function initializeTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}) {
  return call<InitializeResult>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      currency: "NGN",
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: input.metadata,
    }),
  });
}

export type Transaction = {
  id: number;
  status: "success" | "failed" | "abandoned" | "ongoing" | "pending" | "reversed";
  reference: string;
  amount: number;
  currency: string;
  channel: string;
  paid_at: string | null;
  customer: { email: string };
  metadata: unknown;
};

export function verifyTransaction(reference: string) {
  return call<Transaction>(`/transaction/verify/${encodeURIComponent(reference)}`);
}

export type Refund = { id: number; status: string; amount: number; transaction: { reference: string } };

/** Called only after an operator approves a cancellation in admin. */
export function createRefund(input: { transactionReference: string; amountKobo?: number; note?: string }) {
  return call<Refund>("/refund", {
    method: "POST",
    body: JSON.stringify({
      transaction: input.transactionReference,
      amount: input.amountKobo,
      merchant_note: input.note,
    }),
  });
}

/** Paystack signs webhooks with HMAC-SHA512 of the raw body using the secret key. */
export function isValidWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!signature) return false;
  const expected = createHmac("sha512", requireEnv("PAYSTACK_SECRET_KEY")).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(signature, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
