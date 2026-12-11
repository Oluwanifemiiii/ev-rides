import Link from "next/link";

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const tone: Record<string, string> = {
  confirmed: "bg-emerald-100 text-emerald-800",
  processed: "bg-emerald-100 text-emerald-800",
  completed: "bg-emerald-100 text-emerald-800",
  won: "bg-emerald-100 text-emerald-800",
  success: "bg-emerald-100 text-emerald-800",
  scheduled: "bg-sky-soft text-brand-dark",
  boarding: "bg-amber-100 text-amber-800",
  departed: "bg-indigo-100 text-indigo-800",
  new: "bg-amber-100 text-amber-800",
  requested: "bg-amber-100 text-amber-800",
  cancellation_requested: "bg-amber-100 text-amber-800",
  pending_payment: "bg-slate-100 text-slate-700",
  initialized: "bg-slate-100 text-slate-700",
  approved: "bg-indigo-100 text-indigo-800",
  processing: "bg-indigo-100 text-indigo-800",
  contacted: "bg-indigo-100 text-indigo-800",
  quoted: "bg-indigo-100 text-indigo-800",
  refunded: "bg-slate-200 text-slate-700",
  reversed: "bg-slate-200 text-slate-700",
  cancelled: "bg-red-100 text-red-800",
  failed: "bg-red-100 text-red-800",
  payment_failed: "bg-red-100 text-red-800",
  rejected: "bg-red-100 text-red-800",
  lost: "bg-slate-200 text-slate-700",
  expired: "bg-slate-200 text-slate-600",
  abandoned: "bg-slate-200 text-slate-600",
};

const labels: Record<string, string> = {
  cancellation_requested: "Under review",
  pending_payment: "Awaiting payment",
  payment_failed: "Payment failed",
};

export function Badge({ status }: { status: string }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${tone[status] ?? "bg-slate-100 text-slate-700"}`}>
      {labels[status] ?? status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, " ")}
    </span>
  );
}

export function Stat({ label, value, href, hint }: { label: string; value: React.ReactNode; href?: string; hint?: string }) {
  const body = (
    <>
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-2 font-display text-2xl font-bold text-ink sm:text-3xl">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </>
  );
  return href ? (
    <Link href={href} className="card block p-5 transition hover:border-brand">
      {body}
    </Link>
  ) : (
    <div className="card p-5">{body}</div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="card p-8 text-center text-sm text-muted">{children}</div>;
}

/** Scrollable table wrapper. */
export function Table({ children }: { children: React.ReactNode }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3 [&_th]:text-xs [&_th]:font-semibold [&_th]:tracking-wide [&_th]:text-muted [&_th]:uppercase [&_thead]:border-b [&_thead]:border-line [&_tbody_tr]:border-b [&_tbody_tr]:border-line [&_tbody_tr:last-child]:border-0">
        {children}
      </table>
    </div>
  );
}
