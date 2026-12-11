import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { applyChargeResult, ticketPath } from "@/lib/bookings";
import { formatKobo } from "@/lib/money";
import { afterCharge } from "@/lib/notifications";
import { paymentsMode } from "@/lib/paystack";

export const metadata: Metadata = { title: "Mock payment (development)", robots: { index: false } };

/**
 * Development stand-in for Paystack's hosted checkout, used only when no
 * PAYSTACK_SECRET_KEY is set and NODE_ENV isn't production.
 */
export default function MockPayPage(props: PageProps<"/dev/mock-pay">) {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Suspense fallback={<div className="card h-64 animate-pulse" />}>
        <MockPay {...props} />
      </Suspense>
    </div>
  );
}

async function settle(reference: string, outcome: "success" | "failed" | "abandoned") {
  "use server";
  if (paymentsMode() !== "mock") notFound();

  // Real Paystack does a full-page redirect to /checkout/return; a server
  // action redirect is client-side, so go straight to the destination page.
  if (outcome === "abandoned") redirect(`/checkout/payment?reference=${encodeURIComponent(reference)}`);

  const [p] = await db.select().from(schema.payments).where(eq(schema.payments.reference, reference));
  if (!p) notFound();
  const result = await applyChargeResult({
    reference,
    status: outcome,
    amountKobo: p.amountKobo,
    currency: "NGN",
    paidAt: new Date().toISOString(),
    channel: "mock",
    raw: { mock: true, outcome },
  });
  await afterCharge(result);

  if (result.kind === "confirmed" || result.kind === "needs_attention") redirect(ticketPath(result.bookingReference));
  redirect(`/checkout/payment?reference=${encodeURIComponent(reference)}`);
}

async function MockPay({ searchParams }: PageProps<"/dev/mock-pay">) {
  if (process.env.NODE_ENV === "production" || paymentsMode() !== "mock") notFound();
  const { reference } = await searchParams;
  if (typeof reference !== "string") notFound();

  const [p] = await db.select().from(schema.payments).where(eq(schema.payments.reference, reference));
  if (!p) notFound();

  return (
    <div className="card overflow-hidden">
      <div className="bg-amber-50 px-6 py-3 text-xs font-semibold text-warn">
        DEVELOPMENT MOCK · No money moves. Set PAYSTACK_SECRET_KEY to use real Paystack test checkout.
      </div>
      <div className="p-6">
        <p className="text-sm text-muted">Paying</p>
        <p className="font-display text-3xl font-bold">{formatKobo(p.amountKobo)}</p>
        <p className="mt-1 text-xs break-all text-muted">Ref {reference}</p>
        <div className="mt-6 grid gap-3">
          <form action={settle.bind(null, reference, "success")}>
            <button className="btn-primary w-full">Simulate successful payment</button>
          </form>
          <form action={settle.bind(null, reference, "failed")}>
            <button className="btn-ghost w-full">Simulate declined card</button>
          </form>
          <form action={settle.bind(null, reference, "abandoned")}>
            <button className="btn-ghost w-full">Close checkout without paying</button>
          </form>
        </div>
      </div>
    </div>
  );
}
