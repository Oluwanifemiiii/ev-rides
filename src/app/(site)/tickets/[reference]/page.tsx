import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getBookingForTicket, isValidTicketSig } from "@/lib/bookings";
import { formatDate, formatDuration, formatTime } from "@/lib/format";
import { formatKobo } from "@/lib/money";
import { PrintedTicket } from "./printed-ticket";
import { AutoRefresh, PrintButton } from "./ticket-client";

export const metadata: Metadata = {
  title: "Your ticket",
  robots: { index: false },
};

export default function TicketPage(props: PageProps<"/tickets/[reference]">) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 print:max-w-none print:p-0">
      <Suspense
        fallback={<div className="card h-96 animate-pulse" aria-busy="true" />}
      >
        <Ticket {...props} />
      </Suspense>
    </div>
  );
}

async function Ticket({
  params,
  searchParams,
}: PageProps<"/tickets/[reference]">) {
  const [{ reference }, { sig }] = await Promise.all([params, searchParams]);
  if (!isValidTicketSig(reference, typeof sig === "string" ? sig : undefined))
    notFound();

  const b = await getBookingForTicket(reference);
  if (!b) notFound();

  if (b.status === "pending_payment") {
    return (
      <div className="card p-8 text-center">
        <AutoRefresh seconds={4} />
        <p className="eyebrow text-brand">Confirming payment</p>
        <h1 className="mt-3 text-2xl">
          Hang tight, we’re confirming with Paystack.
        </h1>
        <p className="mt-2 text-sm text-muted">
          This page updates automatically. Your ticket will also be emailed to{" "}
          {b.contact_email}.
        </p>
      </div>
    );
  }

  if (b.status === "expired" || b.status === "payment_failed") {
    return (
      <div className="card p-8 text-center">
        <h1 className="text-2xl">This booking wasn’t completed</h1>
        <p className="mt-2 text-sm text-muted">
          No payment was taken and the seats were released.
        </p>
        <Link href="/#book" className="btn-primary mt-6">
          Search again
        </Link>
      </div>
    );
  }

  const confirmed = b.status === "confirmed";
  const statusLabel: Record<string, string> = {
    confirmed: "Confirmed",
    cancellation_requested: "Under review",
    cancelled: "Cancelled",
    refunded: "Cancelled · Refunded",
  };

  return (
    <>
      <PrintedTicket b={b} />
      <div className="print:hidden">
        {b.status === "cancellation_requested" && (
          <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-warn">
            We’ve received your payment and our team is reviewing this booking.
            We’ll contact you at {b.contact_email}.
          </p>
        )}

        <article className="card overflow-hidden">
          <header className="bg-ink px-6 py-6 text-white sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <p className="eyebrow text-sky">EV Rides · E-ticket</p>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${confirmed ? "bg-sky text-ink" : "bg-white/15 text-white"}`}
              >
                {statusLabel[b.status] ?? b.status}
              </span>
            </div>
            <div className="mt-5 flex items-center gap-4">
              <div>
                <p className="font-display text-3xl font-bold">
                  {formatTime(b.departAt)}
                </p>
                <p className="text-sm text-white/75">{b.from_city}</p>
              </div>
              <div className="flex flex-1 flex-col items-center text-[11px] text-white/60">
                <span>{formatDuration(b.departAt, b.arriveAt)}</span>
                <span className="my-1 h-px w-full bg-white/25" />
              </div>
              <div className="text-right">
                <p className="font-display text-3xl font-bold">
                  {formatTime(b.arriveAt)}
                </p>
                <p className="text-sm text-white/75">{b.to_city}</p>
              </div>
            </div>
            <p className="mt-3 text-sm text-white/80">
              {formatDate(b.departAt)} · times in WAT
            </p>
          </header>

          <div className="grid gap-6 p-6 sm:grid-cols-[1fr_auto] sm:p-8">
            <div>
              <p className="text-xs text-muted">Booking reference</p>
              <p className="font-display text-3xl font-bold tracking-wider">
                {b.reference}
              </p>
              {confirmed ? (
                <p className="mt-1 text-xs text-muted">
                  Show this at boarding.
                </p>
              ) : (
                <p className="mt-1 text-xs font-semibold text-danger">
                  Not valid for travel
                </p>
              )}
            </div>
          </div>

          <dl className="mx-6 mb-6 divide-y divide-line rounded-xl border border-line text-sm sm:mx-8">
            {b.seats.map((s) => (
              <div
                key={s.seat}
                className="flex justify-between gap-4 px-4 py-3"
              >
                <dt className="text-muted">Seat {s.seat}</dt>
                <dd className="font-semibold">{s.name}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-muted">Boarding</dt>
              <dd className="text-right">
                {b.from_terminal}
                {b.from_address ? `, ${b.from_address}` : ""}
              </dd>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-muted">Drop-off</dt>
              <dd className="text-right">
                {b.to_terminal}
                {b.to_address ? `, ${b.to_address}` : ""}
              </dd>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-muted">Total paid</dt>
              <dd className="font-semibold">{formatKobo(b.totalKobo)}</dd>
            </div>
          </dl>
        </article>

        <div className="mt-6 flex flex-wrap gap-3">
          {confirmed && <PrintButton />}
          <Link href="/#book" className="btn-ghost">
            Book another trip
          </Link>
        </div>
        {confirmed && (
          <p className="mt-4 text-xs text-muted">
            A copy has been sent to {b.contact_email}. Keep this link private;
            it opens your ticket.
          </p>
        )}
      </div>
    </>
  );
}
