import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { searchBookings } from "@/lib/admin-data";
import { formatDateTime } from "@/lib/format";
import { formatKobo } from "@/lib/money";
import { Badge, Empty, PageHeader, Table } from "../_components/ui";

// Signed-in, per-request data: navigations wait for the server (with the loading skeleton).
export const instant = false;

export const metadata: Metadata = { title: "Bookings" };

const STATUSES = [
  ["", "Active & past (hide abandoned)"],
  ["confirmed", "Confirmed"],
  ["cancellation_requested", "Under review"],
  ["pending_payment", "Awaiting payment"],
  ["cancelled", "Cancelled"],
  ["refunded", "Refunded"],
  ["expired", "Expired holds"],
  ["payment_failed", "Payment failed"],
  ["all", "Everything"],
] as const;

export default async function BookingsPage({ searchParams }: PageProps<"/admin/bookings">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const status = typeof sp.status === "string" ? sp.status : "";
  const rows = await searchBookings({ q, status });

  return (
    <>
      <PageHeader title="Bookings" description="Search by booking reference, email, phone number or passenger name." />
      <Form action="/admin/bookings" className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="EVR-7K3P9Q, email, phone or name" className="field max-w-sm flex-1" aria-label="Search" />
        <select name="status" defaultValue={status} className="field w-auto" aria-label="Status">
          {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button className="btn-primary">Search</button>
      </Form>

      {rows.length === 0 ? (
        <Empty>No bookings match.</Empty>
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Reference</th>
              <th>Trip</th>
              <th>Passengers</th>
              <th>Contact</th>
              <th>Total</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.reference} className="hover:bg-cream">
                <td>
                  <Link href={`/admin/bookings/${b.reference}`} className="font-mono font-semibold text-brand">{b.reference}</Link>
                  <p className="text-xs text-muted">Booked {formatDateTime(b.createdAt)}</p>
                </td>
                <td>
                  {b.fromCity} → {b.toCity}
                  <p className="text-xs text-muted">{formatDateTime(b.departAt)}</p>
                </td>
                <td className="max-w-48 truncate">{b.passengers}</td>
                <td>
                  <p className="max-w-56 truncate">{b.contactEmail}</p>
                  <p className="text-xs text-muted">{b.contactPhone}</p>
                </td>
                <td>{formatKobo(b.totalKobo)}</td>
                <td><Badge status={b.status} /></td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {rows.length === 100 && <p className="mt-3 text-xs text-muted">Showing the 100 most recent. Narrow your search to see older bookings.</p>}
    </>
  );
}
