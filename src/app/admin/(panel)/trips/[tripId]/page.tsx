import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { getTripDetail, type ManifestRow } from "@/lib/admin-data";
import { formatDate, formatTime, toYmd } from "@/lib/format";
import { cancelTrip, setTripStatus, setTripVehicle, toggleCheckIn, toggleSeatBlock } from "../../actions";
import { ActionForm, PrintButton } from "../../_components/action-form";
import { Badge, Empty, PageHeader } from "../../_components/ui";

// Signed-in, per-request data: navigations wait for the server (with the loading skeleton).
export const instant = false;

export const metadata: Metadata = { title: "Trip" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function TripPage({ params }: PageProps<"/admin/trips/[tripId]">) {
  await requireAdmin();
  const { tripId } = await params;
  if (!UUID.test(tripId)) notFound();
  const data = await getTripDetail(tripId);
  if (!data) notFound();
  const { trip, stops, manifest, held, vehicles } = data;

  const live = trip.status !== "cancelled" && trip.status !== "completed";
  const checkedIn = manifest.filter((m) => m.checkedInAt).length;
  const byBoarding = stops
    .map((s) => ({ stop: s, rows: manifest.filter((m) => m.fromSeq === s.seq) }))
    .filter((g) => g.rows.length);

  // Seat state across the whole route: a seat is "sold" if any leg is sold.
  const seatState = (label: string) => {
    if (trip.blockedSeats.includes(label)) return "blocked";
    const legs = manifest.filter((m) => m.seat === label);
    if (legs.length) return legs.some((l) => l.fromSeq === 0 && l.toSeq === stops.length - 1) ? "sold" : "part";
    if (held.some((h) => h.seat === label)) return "held";
    return "free";
  };

  return (
    <>
      <p className="mb-2 text-sm print:hidden">
        <Link href={`/admin/trips?date=${toYmd(trip.departureAt)}`} className="font-semibold text-brand">← Trips</Link>
      </p>
      <PageHeader
        title={`${formatTime(trip.departureAt)} ${trip.routeName}`}
        description={
          <>
            {formatDate(trip.departureAt)} · {stops.map((s) => `${s.city} ${formatTime(new Date(trip.departureAt.getTime() + s.offsetMinutes * 60_000))}`).join(" → ")}
          </>
        }
        actions={
          <>
            <Badge status={trip.status} />
            <PrintButton label="Print manifest" />
          </>
        }
      />
      {trip.status === "cancelled" && trip.notes && (
        <p className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">Cancelled: {trip.notes}</p>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-lg">Passengers</h2>
            <p className="text-sm text-muted">{manifest.length} booked · {checkedIn} checked in</p>
          </div>
          {byBoarding.length === 0 ? (
            <Empty>No passengers yet.</Empty>
          ) : (
            <div className="space-y-6">
              {byBoarding.map(({ stop, rows }) => (
                <div key={stop.seq}>
                  <h3 className="mb-2 text-sm font-semibold text-muted">
                    Boarding at {stop.terminal} · {rows.length}
                  </h3>
                  <div className="card overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
                        <tr>
                          <th className="px-3 py-2">Seat</th>
                          <th className="px-3 py-2">Passenger</th>
                          <th className="px-3 py-2">To</th>
                          <th className="px-3 py-2">Phone</th>
                          <th className="px-3 py-2">Emergency</th>
                          <th className="px-3 py-2">Booking</th>
                          <th className="px-3 py-2 text-right">Check-in</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((m) => <ManifestLine key={m.bookingSeatId} m={m} canCheckIn={live} />)}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-6 print:hidden">
          <section className="card p-5">
            <h2 className="text-base">Seats</h2>
            <p className="mt-1 text-xs text-muted">Click a free seat to block it from sale (crew, fault). Click a blocked seat to release it.</p>
            <div className="mt-4 grid gap-2" style={{ gridTemplateColumns: `repeat(${trip.layout.cols}, minmax(0, 1fr))` }}>
              {trip.layout.seats.map((s) => {
                const state = seatState(s.label);
                const cls = {
                  free: "border-line bg-white hover:border-brand",
                  blocked: "border-slate-400 bg-slate-200 text-slate-600 line-through",
                  sold: "border-brand bg-brand text-white",
                  part: "border-brand bg-sky-soft text-brand-dark",
                  held: "border-amber-300 bg-amber-100 text-amber-900",
                }[state];
                const canToggle = live && (state === "free" || state === "blocked");
                return (
                  <ActionForm key={s.label} action={toggleSeatBlock} className="contents" quiet>
                    <input type="hidden" name="tripId" value={trip.id} />
                    <input type="hidden" name="seat" value={s.label} />
                    <button
                      disabled={!canToggle}
                      title={`Seat ${s.label}: ${state}`}
                      className={`h-10 rounded-lg border text-sm font-semibold disabled:cursor-default ${cls}`}
                      style={{ gridRow: s.row + 1, gridColumn: s.col + 1 }}
                    >
                      {s.label}
                    </button>
                  </ActionForm>
                );
              })}
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-1 text-xs text-muted">
              <li><span className="mr-1 inline-block size-2.5 rounded-sm bg-brand" /> Sold</li>
              <li><span className="mr-1 inline-block size-2.5 rounded-sm bg-sky-soft ring-1 ring-brand" /> Part of route</li>
              <li><span className="mr-1 inline-block size-2.5 rounded-sm bg-amber-100 ring-1 ring-amber-300" /> At checkout</li>
              <li><span className="mr-1 inline-block size-2.5 rounded-sm bg-slate-200 ring-1 ring-slate-400" /> Blocked</li>
            </ul>
          </section>

          {live && (
            <section className="card space-y-4 p-5">
              <ActionForm action={setTripStatus}>
                <input type="hidden" name="tripId" value={trip.id} />
                <label className="block">
                  <span className="label">Status</span>
                  <div className="flex gap-2">
                    <select name="status" defaultValue={trip.status} className="field">
                      <option value="scheduled">Scheduled (on sale)</option>
                      <option value="boarding">Boarding (sales closed)</option>
                      <option value="departed">Departed</option>
                      <option value="completed">Completed</option>
                    </select>
                    <button className="btn-ghost">Save</button>
                  </div>
                </label>
              </ActionForm>
              <ActionForm action={setTripVehicle}>
                <input type="hidden" name="tripId" value={trip.id} />
                <label className="block">
                  <span className="label">Vehicle</span>
                  <div className="flex gap-2">
                    <select name="vehicleId" defaultValue={trip.vehicleId ?? ""} className="field">
                      {!trip.vehicleId && <option value="">Not assigned</option>}
                      {vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                    </select>
                    <button className="btn-ghost">Save</button>
                  </div>
                </label>
              </ActionForm>
            </section>
          )}

          {(trip.status === "scheduled" || trip.status === "boarding") && (
            <details className="card p-5">
              <summary className="cursor-pointer text-sm font-semibold text-danger">Cancel this trip…</summary>
              <p className="mt-3 text-sm text-muted">
                Stops sales and creates a full refund request for each of the {new Set(manifest.map((m) => m.bookingReference)).size} paid bookings. You approve the refunds on the Refunds page. Passengers are emailed.
              </p>
              <ActionForm action={cancelTrip} className="mt-3 space-y-3">
                <input type="hidden" name="tripId" value={trip.id} />
                <label className="block">
                  <span className="label">Reason (shown to passengers)</span>
                  <textarea name="reason" rows={2} className="field" required />
                </label>
                <label className="block">
                  <span className="label">Type CANCEL to confirm</span>
                  <input name="confirm" className="field" autoComplete="off" required />
                </label>
                <button className="btn w-full bg-danger text-white">Cancel trip</button>
              </ActionForm>
            </details>
          )}
        </aside>
      </div>
    </>
  );
}

function ManifestLine({ m, canCheckIn }: { m: ManifestRow; canCheckIn: boolean }) {
  return (
    <tr className="border-b border-line last:border-0">
      <td className="px-3 py-2 font-display text-base font-bold">{m.seat}</td>
      <td className="px-3 py-2">
        <span className="font-medium">{m.passengerName}</span>
        {m.bookingStatus !== "confirmed" && <span className="ml-2"><Badge status={m.bookingStatus} /></span>}
      </td>
      <td className="px-3 py-2">{m.toCity}</td>
      <td className="px-3 py-2 whitespace-nowrap">
        <a href={`tel:${m.passengerPhone ?? m.contactPhone}`} className="hover:text-brand">{m.passengerPhone ?? m.contactPhone}</a>
      </td>
      <td className="px-3 py-2 whitespace-nowrap text-muted">{m.emergencyPhone}</td>
      <td className="px-3 py-2">
        <Link href={`/admin/bookings/${m.bookingReference}`} className="font-mono text-xs hover:text-brand">{m.bookingReference}</Link>
      </td>
      <td className="px-3 py-2 text-right">
        <ActionForm action={toggleCheckIn} className="inline" quiet>
          <input type="hidden" name="bookingSeatId" value={m.bookingSeatId} />
          <button
            disabled={!canCheckIn}
            className={`rounded-lg border px-3 py-1 text-xs font-semibold print:border-0 ${m.checkedInAt ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-line hover:border-brand"}`}
          >
            {m.checkedInAt ? `✓ ${formatTime(m.checkedInAt)}` : "Check in"}
          </button>
        </ActionForm>
      </td>
    </tr>
  );
}
