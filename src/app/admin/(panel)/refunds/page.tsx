import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { listRefunds, type RefundRow } from "@/lib/admin-data";
import { formatDateTime } from "@/lib/format";
import { formatKobo } from "@/lib/money";
import { paymentsMode } from "@/lib/paystack";
import { approveRefundAction, rejectRefundAction } from "../actions";
import { ActionForm } from "../_components/action-form";
import { Badge, Empty, PageHeader } from "../_components/ui";

// Signed-in, per-request data: navigations wait for the server (with the loading skeleton).
export const instant = false;

export const metadata: Metadata = { title: "Refunds" };

export default async function RefundsPage({ searchParams }: PageProps<"/admin/refunds">) {
  await requireAdmin();
  const show = (await searchParams).show === "all" ? "all" : "open";
  const refunds = await listRefunds(show);

  return (
    <>
      <PageHeader
        title="Refunds"
        description="Every refund is approved here before money moves. Approving releases the seats and sends the refund through Paystack."
        actions={
          <div className="flex rounded-xl border border-line bg-white p-1 text-sm font-semibold">
            <Link href="/admin/refunds" className={`rounded-lg px-3 py-1.5 ${show === "open" ? "bg-ink text-white" : "text-muted"}`}>Open</Link>
            <Link href="/admin/refunds?show=all" className={`rounded-lg px-3 py-1.5 ${show === "all" ? "bg-ink text-white" : "text-muted"}`}>All</Link>
          </div>
        }
      />
      {paymentsMode() === "mock" && (
        <p className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Development mode: approved refunds are marked refunded straight away without contacting Paystack.
        </p>
      )}
      {refunds.length === 0 ? (
        <Empty>{show === "open" ? "Nothing to review." : "No refunds yet."}</Empty>
      ) : (
        <div className="space-y-3">
          {refunds.map((r) => <RefundCard key={r.id} r={r} />)}
        </div>
      )}
    </>
  );
}

function RefundCard({ r }: { r: RefundRow }) {
  const actionable = r.status === "requested" || r.status === "failed";
  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display text-xl font-bold">{formatKobo(r.amountKobo)}</p>
          <p className="text-sm">
            <Link href={`/admin/bookings/${r.bookingReference}`} className="font-mono font-semibold text-brand">{r.bookingReference}</Link>
            <span className="text-muted"> · {r.route} · departs {formatDateTime(r.departAt)}</span>
          </p>
          <p className="text-xs text-muted">{r.contactEmail} · requested {formatDateTime(r.createdAt)}</p>
        </div>
        <Badge status={r.status} />
      </div>
      {r.reason && <p className="mt-3 rounded-lg bg-cream p-3 text-sm">{r.reason}</p>}
      {r.operatorNote && (
        <p className="mt-2 text-sm">
          <span className="text-muted">Decision:</span> {r.operatorNote}
          {r.decidedBy && <span className="text-muted"> — {r.decidedBy}{r.decidedAt ? `, ${formatDateTime(r.decidedAt)}` : ""}</span>}
        </p>
      )}
      {r.status === "failed" && <p className="mt-2 text-sm text-danger">Paystack rejected the last attempt. Check the amount and try again.</p>}

      {actionable && (
        <div className="mt-4 grid gap-4 border-t border-line pt-4 md:grid-cols-2">
          <ActionForm action={approveRefundAction} className="space-y-2" confirm={`Approve this refund and send it through Paystack?`}>
            <input type="hidden" name="refundId" value={r.id} />
            <label className="block">
              <span className="label">Refund amount (₦) · paid {formatKobo(r.paidKobo)}</span>
              <input name="amount" type="number" min={1} max={r.paidKobo / 100} step="0.01" defaultValue={r.amountKobo / 100} className="field" required />
            </label>
            <input name="note" className="field" placeholder="Note (optional)" aria-label="Note" />
            <button className="btn-primary w-full">{r.status === "failed" ? "Retry refund" : "Approve refund"}</button>
          </ActionForm>
          <ActionForm action={rejectRefundAction} className="space-y-2">
            <input type="hidden" name="refundId" value={r.id} />
            <label className="block">
              <span className="label">Decline with a reason</span>
              <textarea name="note" rows={2} className="field" required />
            </label>
            <p className="text-xs text-muted">
              {r.seatsActive
                ? "The booking will stay confirmed."
                : "This booking no longer holds its seats, so declining cancels it with no refund."}
            </p>
            <button className="btn-ghost w-full">Decline</button>
          </ActionForm>
        </div>
      )}
    </article>
  );
}
