import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { listEnquiries } from "@/lib/admin-data";
import { formatDateTime, formatYmd } from "@/lib/format";
import { setEnquiryStatus } from "../actions";
import { ActionForm } from "../_components/action-form";
import { Badge, Empty, PageHeader } from "../_components/ui";

// Signed-in, per-request data: navigations wait for the server (with the loading skeleton).
export const instant = false;

export const metadata: Metadata = { title: "Group enquiries" };

const FILTERS = ["", "new", "contacted", "quoted", "won", "lost"] as const;

export default async function EnquiriesPage({ searchParams }: PageProps<"/admin/enquiries">) {
  await requireAdmin();
  const status = (await searchParams).status;
  const current = typeof status === "string" ? status : "";
  const rows = await listEnquiries(current);

  return (
    <>
      <PageHeader title="Group enquiries" description="Charter and group travel requests from the website." />
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Filter">
        {FILTERS.map((f) => (
          <Link
            key={f}
            href={f ? `/admin/enquiries?status=${f}` : "/admin/enquiries"}
            className={`chip ${current === f ? "border-ink bg-ink text-white" : ""}`}
          >
            {f ? f.charAt(0).toUpperCase() + f.slice(1) : "All"}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <Empty>No enquiries{current ? ` marked ${current}` : ""}.</Empty>
      ) : (
        <div className="space-y-3">
          {rows.map((e) => (
            <article key={e.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    {e.contact_name}
                    {e.organisation && <span className="font-normal text-muted"> · {e.organisation}</span>}
                  </p>
                  <p className="text-xs text-muted">{e.reference} · received {formatDateTime(e.createdAt)}</p>
                </div>
                <Badge status={e.status} />
              </div>
              <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div><dt className="text-muted">Route</dt><dd>{e.from_city ?? "?"} → {e.to_city ?? "?"}</dd></div>
                <div><dt className="text-muted">Travel</dt><dd>{e.travel_date ? formatYmd(e.travel_date) : "Flexible"}{e.return_date ? `, back ${formatYmd(e.return_date)}` : ""}</dd></div>
                <div><dt className="text-muted">Group size</dt><dd>{e.passengers} people</dd></div>
                <div><dt className="text-muted">Contact</dt><dd><a href={`mailto:${e.email}`} className="text-brand">{e.email}</a><br /><a href={`tel:${e.phone}`}>{e.phone}</a></dd></div>
              </dl>
              {(e.trip_purpose || e.notes) && (
                <p className="mt-3 rounded-lg bg-cream p-3 text-sm whitespace-pre-line">
                  {e.trip_purpose && <strong>{e.trip_purpose}. </strong>}
                  {e.notes}
                </p>
              )}
              <ActionForm action={setEnquiryStatus} className="mt-3 flex flex-wrap items-center gap-2">
                <input type="hidden" name="id" value={e.id} />
                <select name="status" defaultValue={e.status} className="field w-auto" aria-label="Status">
                  {FILTERS.filter(Boolean).map((f) => <option key={f} value={f}>{f.charAt(0).toUpperCase() + f.slice(1)}</option>)}
                </select>
                <button className="btn-ghost">Update</button>
              </ActionForm>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
