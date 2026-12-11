import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getBookingForTicket, getPaymentByReference, ticketPath } from "@/lib/bookings";
import { formatDate, formatTime } from "@/lib/format";
import { formatKobo } from "@/lib/money";
import { HoldCountdown } from "./hold-countdown";
import { RetryButton } from "./retry-button";

export const metadata: Metadata = { title: "Complete your payment" };

export default function PaymentPage(props: PageProps<"/checkout/payment">) {
  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <Suspense fallback={<div className="card h-72 animate-pulse" aria-busy="true" />}>
        <PaymentStatus {...props} />
      </Suspense>
    </div>
  );
}

async function PaymentStatus({ searchParams }: PageProps<"/checkout/payment">) {
  const { reference } = await searchParams;
  if (typeof reference !== "string") redirect("/");

  const payment = await getPaymentByReference(reference);
  if (!payment) redirect("/");
  const b = await getBookingForTicket(payment.bookingReference);
  if (!b) redirect("/");

  if (b.status === "confirmed" || b.status === "cancellation_requested") redirect(ticketPath(b.reference));

  const holdActive = b.status === "pending_payment" && b.holdExpiresAt && b.holdExpiresAt > new Date();

  return (
    <div className="card p-6 sm:p-8">
      <p className="eyebrow text-warn">{holdActive ? "Payment not completed" : "Seat hold ended"}</p>
      <h1 className="mt-3 text-2xl tracking-tight">
        {holdActive ? "Your seats are still held." : "This booking wasn’t completed."}
      </h1>
      <p className="mt-2 text-sm text-muted">
        {b.from_city} → {b.to_city} · {formatDate(b.departAt)} · {formatTime(b.departAt)} WAT · Seats {b.seats.map((s) => s.seat).join(", ")}
      </p>

      {holdActive ? (
        <>
          <p className="mt-5 text-sm">
            We didn’t receive your payment. You can try again; your seats are held for{" "}
            <HoldCountdown until={b.holdExpiresAt!.toISOString()} />.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <RetryButton reference={reference} label={`Pay ${formatKobo(b.totalKobo)}`} />
            <Link href="/#book" className="btn-ghost">Start over</Link>
          </div>
          <p className="mt-4 text-xs text-muted">
            If money left your account, don’t pay again: your booking will confirm automatically within a few minutes.
          </p>
        </>
      ) : (
        <>
          <p className="mt-5 text-sm">No payment was taken for this booking and the seats have been released.</p>
          <Link href="/#book" className="btn-primary mt-6">Search again</Link>
        </>
      )}
    </div>
  );
}
