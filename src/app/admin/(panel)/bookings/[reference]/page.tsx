import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { getBookingAdmin } from "@/lib/admin-data";
import { getBookingForTicket } from "@/lib/bookings";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import { formatKobo } from "@/lib/money";
import { cancelAndRefund, cancelWithoutRefund, resendTicket, ticketLink } from "../../actions";
import { ActionForm, CopyLinkButton } from "../../_components/action-form";
import { Badge, PageHeader } from "../../_components/ui";

// Signed-in, per-request data: navigations wait for the server (with the loading skeleton).
export const instant = false;

export const metadata: Metadata = { title: "Booking" };

export default async function BookingPage({ params }: PageProps<"/admin/bookings/[reference]">) {
  await requireAdmin();
  const reference = decodeURIComponent((await params).reference).toUpperCase();
  const [data, ticket] = await Promise.all([getBookingAdmin(reference), getBookingForTicket(reference)]);
  if (!data || !ticket) notFound();
  const { booking, seats, payments, refunds } = data;
  const paid = payments.find((p) => p.status === "success");
  const openRefund = refunds.find((r) => ["requested", "approved", "processing", "failed"].includes(r.refund.status));
  const getLink = ticketLink.bind(null, booking.reference);

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/bookings" className="font-semibold text-brand">← Bookings</Link>
      </p>
      <PageHeader
        title={booking.reference}
        description={`${ticket.from_city} → ${ticket.to_city} · ${formatDate(ticket.departAt)}, ${formatTime(ticket.departAt)}`}
        actions={<Badge status={booking.status} />}
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="text-base">Passengers</h2>
            <ul className="mt-3 divide-y divide-line text-sm">
              {seats.map((s) => (
                <li key={s.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2">
                  <span className="w-14 font-display font-bold">Seat {s.seatLabel}</span>
                  <span className="min-w-40 flex-1 font-medium">{s.passengerName}</span>
                  <span className="text-muted">{s.passengerPhone ?? "—"}</span>
                  <span className="text-muted">Emergency {s.emergencyContactPhone}</span>
                  {!s.isActive && <span className="text-xs text-muted">(seat released)</span>}
                  {s.checkedInAt && <span className="text-xs font-semibold text-emerald-700">Checked in {formatTime(s.checkedInAt)}</span>}
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5">
            <h2 className="text-base">Trip</h2>
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <div><dt className="text-muted">Boarding</dt><dd>{ticket.from_terminal} · {formatTime(ticket.departAt)}</dd></div>
              <div><dt className="text-muted">Drop-off</dt><dd>{ticket.to_terminal} · {formatTime(ticket.arriveAt)}</dd></div>
              <div><dt className="text-muted">Contact</dt><dd><a href={`mailto:${booking.contactEmail}`} className="text-brand">{booking.contactEmail}</a></dd></div>
              <div><dt className="text-muted">Phone</dt><dd><a href={`tel:${booking.contactPhone}`}>{booking.contactPhone}</a></dd></div>
              <div><dt className="text-muted">Booked</dt><dd>{formatDateTime(booking.createdAt)}</dd></div>
              <div><dt className="text-muted">Total</dt><dd className="font-semibold">{formatKobo(booking.totalKobo)}</dd></div>
            </dl>
            <Link href={`/admin/trips/${booking.tripId}`} className="mt-4 inline-block text-sm font-semibold text-brand">Open trip manifest →</Link>
          </section>

          <section className="card p-5">
            <h2 className="text-base">Payments</h2>
            {payments.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No payment attempts.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line text-sm">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                    <span className="font-mono text-xs">{p.reference}</span>
                    <span>{formatKobo(p.amountKobo)}</span>
                    <span className="text-muted">{p.channel ?? ""}</span>
                    <span className="text-muted">{formatDateTime(p.paidAt ?? p.createdAt)}</span>
                    <span className="ml-auto"><Badge status={p.status} /></span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {refunds.length > 0 && (
            <section className="card p-5">
              <h2 className="text-base">Refunds</h2>
              <ul className="mt-3 divide-y divide-line text-sm">
                {refunds.map(({ refund: r, decidedBy }) => (
                  <li key={r.id} className="py-2">
                    <div className="flex flex-wrap items-center gap-x-4">
                      <span className="font-semibold">{formatKobo(r.amountKobo)}</span>
                      <span className="text-muted">{formatDateTime(r.createdAt)}</span>
                      <span className="ml-auto"><Badge status={r.status} /></span>
                    </div>
                    {r.passengerReason && <p className="mt-1 text-muted">{r.passengerReason}</p>}
                    {r.operatorNote && <p className="mt-1">Note: {r.operatorNote}{decidedBy ? ` (${decidedBy})` : ""}</p>}
                  </li>
                ))}
              </ul>
              {openRefund && <Link href="/admin/refunds" className="mt-3 inline-block text-sm font-semibold text-brand">Review on the Refunds page →</Link>}
            </section>
          )}
        </div>

        <aside className="space-y-4">
          {booking.status === "confirmed" && (
            <section className="card space-y-3 p-5">
              <h2 className="text-base">Ticket</h2>
              <div className="flex flex-wrap gap-2">
                <ActionForm action={resendTicket}>
                  <input type="hidden" name="reference" value={booking.reference} />
                  <button className="btn-ghost">Email ticket again</button>
                </ActionForm>
                <CopyLinkButton getLink={getLink} />
              </div>
              <p className="text-xs text-muted">The link opens the passenger’s ticket. Share it only with them.</p>
            </section>
          )}

          {booking.status === "confirmed" && paid && !openRefund && (
            <>
              <details className="card p-5">
                <summary className="cursor-pointer text-sm font-semibold">Cancel and refund…</summary>
                <ActionForm action={cancelAndRefund} className="mt-3 space-y-3" confirm="Cancel this booking and send the refund through Paystack?">
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <label className="block">
                    <span className="label">Refund amount (₦)</span>
                    <input name="amount" type="number" min={1} max={paid.amountKobo / 100} step="0.01" defaultValue={paid.amountKobo / 100} className="field" required />
                    <span className="mt-1 block text-xs text-muted">Paid {formatKobo(paid.amountKobo)}. Paystack may keep its fee on refunds.</span>
                  </label>
                  <label className="block">
                    <span className="label">Note</span>
                    <textarea name="note" rows={2} className="field" placeholder="e.g. Passenger called to cancel" required />
                  </label>
                  <button className="btn-primary w-full">Cancel and refund</button>
                </ActionForm>
              </details>
              <details className="card p-5">
                <summary className="cursor-pointer text-sm font-semibold text-danger">Cancel without refund…</summary>
                <ActionForm action={cancelWithoutRefund} className="mt-3 space-y-3" confirm="Cancel this booking without a refund? Seats go back on sale.">
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <label className="block">
                    <span className="label">Note</span>
                    <textarea name="note" rows={2} className="field" placeholder="e.g. No-show, terms section 4" required />
                  </label>
                  <button className="btn w-full bg-danger text-white">Cancel without refund</button>
                </ActionForm>
              </details>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
