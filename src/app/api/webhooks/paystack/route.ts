import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { applyChargeResult } from "@/lib/bookings";
import { applyRefundEvent } from "@/lib/refunds";
import { afterCharge } from "@/lib/notifications";
import { isValidWebhookSignature } from "@/lib/paystack";

/**
 * Paystack webhook. Set in the Paystack dashboard as
 *   {APP_URL}/api/webhooks/paystack
 *
 * Signature-checked, stored once (deduped by body hash), then applied.
 * Returning non-2xx makes Paystack retry, so we only do that when
 * processing genuinely failed.
 */
export async function POST(request: Request) {
  if (!process.env.PAYSTACK_SECRET_KEY) {
    return new Response("Payments not configured", { status: 503 });
  }

  const rawBody = await request.text();
  if (!isValidWebhookSignature(rawBody, request.headers.get("x-paystack-signature"))) {
    return new Response("Invalid signature", { status: 401 });
  }

  const payload = JSON.parse(rawBody) as { event: string; data: Record<string, unknown> };
  const dedupeKey = createHash("sha256").update(rawBody).digest("hex");

  const [event] = await db
    .insert(schema.webhookEvents)
    .values({ provider: "paystack", event: payload.event, dedupeKey, payload })
    .onConflictDoNothing()
    .returning({ id: schema.webhookEvents.id });

  if (!event) return new Response("ok"); // duplicate delivery

  try {
    if (payload.event === "charge.success") {
      const d = payload.data as { reference: string; amount: number; currency: string; paid_at?: string; channel?: string };
      const outcome = await applyChargeResult({
        reference: d.reference,
        status: "success",
        amountKobo: d.amount,
        currency: d.currency,
        paidAt: d.paid_at,
        channel: d.channel,
        raw: payload.data,
      });
      if (outcome.kind === "unknown_reference") console.warn("Paystack charge for unknown reference", d.reference);
      await afterCharge(outcome);
    }
    if (payload.event.startsWith("refund.")) {
      const ours = await applyRefundEvent(payload.event, payload.data);
      if (!ours) console.warn("Paystack refund event for unknown refund", payload.event, payload.data.id);
    }

    await db.update(schema.webhookEvents).set({ processedAt: new Date() }).where(eq(schema.webhookEvents.id, event.id));
    return new Response("ok");
  } catch (e) {
    console.error("Paystack webhook processing failed", payload.event, e);
    // Allow Paystack's retry to be processed again.
    await db.delete(schema.webhookEvents).where(eq(schema.webhookEvents.id, event.id));
    return new Response("Processing failed", { status: 500 });
  }
}
