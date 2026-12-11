import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { getScheduleOptions, listTripsOn } from "@/lib/admin-data";
import { addDays, formatTime, formatYmd, todayYmd } from "@/lib/format";
import { formatKobo } from "@/lib/money";
import { createSchedule } from "../actions";
import { ActionForm } from "../_components/action-form";
import { Badge, Empty, PageHeader, Table } from "../_components/ui";

// Signed-in, per-request data: navigations wait for the server (with the loading skeleton).
export const instant = false;

export const metadata: Metadata = { title: "Trips" };

export default async function TripsPage({ searchParams }: PageProps<"/admin/trips">) {
  await requireAdmin();
  const { date } = await searchParams;
  const today = todayYmd();
  const day = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today;
  const [trips, options] = await Promise.all([listTripsOn(day), getScheduleOptions()]);

  return (
    <>
      <PageHeader title="Trips & manifests" description="Open a trip for its passenger list, check-in and seat controls." />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={`/admin/trips?date=${addDays(day, -1)}`} className="btn-ghost px-3" aria-label="Previous day">←</Link>
        <form className="flex items-center gap-2">
          <input type="date" name="date" defaultValue={day} className="field w-auto" aria-label="Date" />
          <button className="btn-ghost">Go</button>
        </form>
        <Link href={`/admin/trips?date=${addDays(day, 1)}`} className="btn-ghost px-3" aria-label="Next day">→</Link>
        {day !== today && <Link href="/admin/trips" className="text-sm font-semibold text-brand">Today</Link>}
        <p className="ml-auto font-semibold">{formatYmd(day)}</p>
      </div>

      {trips.length === 0 ? (
        <Empty>No trips on this day.</Empty>
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Departs</th>
              <th>Route</th>
              <th>Passengers</th>
              <th>Vehicle</th>
              <th>Sold</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {trips.map((t) => (
              <tr key={t.id} className="hover:bg-cream">
                <td className="font-display text-base font-bold">
                  <Link href={`/admin/trips/${t.id}`} className="hover:text-brand">{formatTime(t.departureAt)}</Link>
                </td>
                <td>
                  <Link href={`/admin/trips/${t.id}`} className="font-medium hover:text-brand">{t.routeName}</Link>
                </td>
                <td>
                  {t.passengers} / {t.totalSeats - t.blocked}
                  {t.held > 0 && <span className="text-muted"> · {t.held} held</span>}
                </td>
                <td className="text-muted">{t.vehicle ?? "Not assigned"}</td>
                <td>{formatKobo(t.revenueKobo)}</td>
                <td><Badge status={t.status} /></td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <section className="card mt-8 p-5 sm:p-6">
        <h2 className="text-lg">Add departures</h2>
        <p className="mt-1 text-sm text-muted">
          Creates one trip per day per time (WAT). Existing departures are skipped, so it’s safe to re-run.
        </p>
        <ActionForm action={createSchedule} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label>
            <span className="label">Route</span>
            <select name="routeId" className="field" required>
              {options.routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
          <label>
            <span className="label">Vehicle</span>
            <select name="vehicleId" className="field" required>
              {options.vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </label>
          <label>
            <span className="label">Departure times</span>
            <input name="times" className="field" placeholder="07:00, 13:00" defaultValue="07:00, 13:00" required />
          </label>
          <label>
            <span className="label">From</span>
            <input type="date" name="fromDate" className="field" defaultValue={today} min={today} required />
          </label>
          <label>
            <span className="label">To</span>
            <input type="date" name="toDate" className="field" defaultValue={addDays(today, 6)} min={today} required />
          </label>
          <div className="flex items-end">
            <button className="btn-primary w-full">Add departures</button>
          </div>
        </ActionForm>
      </section>
    </>
  );
}
