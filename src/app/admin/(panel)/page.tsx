import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { getDashboard, listTripsOn } from "@/lib/admin-data";
import { formatTime, todayYmd, formatYmd } from "@/lib/format";
import { formatKobo } from "@/lib/money";
import { paymentsMode } from "@/lib/paystack";
import { emailEnabled } from "@/lib/email";
import { Badge, Empty, PageHeader, Stat } from "./_components/ui";

// Signed-in, per-request data: navigations wait for the server (with the loading skeleton).
export const instant = false;

export default async function AdminHome() {
  const admin = await requireAdmin();
  const today = todayYmd();
  const [d, trips] = await Promise.all([getDashboard(), listTripsOn(today)]);
  const setup = [
    paymentsMode() === "mock" && "Paystack isn’t connected: checkout is using the development mock.",
    !emailEnabled() && "Email isn’t connected: tickets and sign-in codes aren’t being emailed.",
  ].filter(Boolean) as string[];

  return (
    <>
      <PageHeader title={`Good day, ${admin.name.split(" ")[0]}`} description={formatYmd(today)} />

      {setup.length > 0 && (
        <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Setup needed before launch</p>
          <ul className="mt-1 list-disc pl-5">
            {setup.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Passengers today" value={d.passengersToday} hint={`${d.tripsToday} trips`} href="/admin/trips" />
        <Stat label="Paid today" value={formatKobo(d.revenueTodayKobo)} hint={`${formatKobo(d.revenue7dKobo)} last 7 days`} />
        <Stat label="Refunds to review" value={d.refundsOpen} hint={d.refundsFailed ? `${d.refundsFailed} failed, needs retry` : undefined} href="/admin/refunds" />
        <Stat label="New group enquiries" value={d.enquiriesNew} href="/admin/enquiries?status=new" />
      </div>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg">Today’s departures</h2>
          <Link href="/admin/trips" className="text-sm font-semibold text-brand">All trips</Link>
        </div>
        {trips.length === 0 ? (
          <Empty>No trips today. <Link href="/admin/trips" className="font-semibold text-brand">Add a schedule</Link></Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {trips.map((t) => {
              const sellable = t.totalSeats - t.blocked;
              return (
                <Link key={t.id} href={`/admin/trips/${t.id}`} className="card block p-5 transition hover:border-brand">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-2xl font-bold">{formatTime(t.departureAt)}</p>
                      <p className="text-sm text-muted">{t.routeName}</p>
                    </div>
                    <Badge status={t.status} />
                  </div>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
                    <div className="h-full bg-brand" style={{ width: `${Math.min(100, (t.passengers / Math.max(1, sellable)) * 100)}%` }} />
                  </div>
                  <p className="mt-2 text-sm">
                    <strong>{t.passengers}</strong> passenger{t.passengers === 1 ? "" : "s"}
                    <span className="text-muted"> · {sellable} seats{t.held ? ` · ${t.held} held` : ""}{t.vehicle ? ` · ${t.vehicle}` : ""}</span>
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {d.holdsActive > 0 && (
        <p className="mt-6 text-xs text-muted">{d.holdsActive} booking{d.holdsActive === 1 ? " is" : "s are"} currently at checkout.</p>
      )}
    </>
  );
}
