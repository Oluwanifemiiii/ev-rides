export function ProsePage({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <p className="eyebrow text-brand">{eyebrow}</p>
      <h1 className="mt-4 text-[34px] leading-tight tracking-tight">{title}</h1>
      {intro && <p className="mt-4 text-[15px] leading-relaxed text-muted">{intro}</p>}
      <div className="mt-10 space-y-8 text-[15px] leading-relaxed [&_h2]:mb-2 [&_h2]:text-lg [&_p]:text-ink/85">{children}</div>
    </div>
  );
}

/** Flags copy that the operator must supply or approve before launch. */
export function Pending({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-warn/40 bg-amber-50 px-4 py-3 text-sm text-warn">{children}</p>;
}
