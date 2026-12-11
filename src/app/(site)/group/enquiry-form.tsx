"use client";

import Link from "next/link";
import { useActionState } from "react";
import { submitEnquiry, type EnquiryState } from "./actions";

type City = { slug: string; name: string };

export function EnquiryForm({ cities }: { cities: City[] }) {
  const [state, action, pending] = useActionState<EnquiryState, FormData>(submitEnquiry, { status: "idle" });

  if (state.status === "sent") {
    return (
      <div className="card p-8">
        <p className="eyebrow text-brand">Request received</p>
        <h2 className="mt-3 text-2xl">Thanks, we’ll be in touch.</h2>
        <p className="mt-3 text-sm text-muted">
          Your reference is <strong className="text-ink">{state.reference}</strong>. Our team will contact you at {state.email} with
          availability and a quote.
        </p>
        <Link href="/" className="btn-ghost mt-6">Back to EV Rides</Link>
      </div>
    );
  }

  const err = (k: string) => (state.status === "error" ? state.fieldErrors[k]?.[0] : undefined);
  const val = (k: string) => (state.status === "error" ? state.values[k] : undefined);

  return (
    <form action={action} className="card grid gap-5 p-6 sm:grid-cols-2 sm:p-8" noValidate>
      <F label="Your name" name="contactName" error={err("contactName")}>
        <input name="contactName" className="field" autoComplete="name" defaultValue={val("contactName")} required />
      </F>
      <F label="Organisation (optional)" name="organisation">
        <input name="organisation" className="field" autoComplete="organization" defaultValue={val("organisation")} />
      </F>
      <F label="Email" name="email" error={err("email")}>
        <input name="email" type="email" className="field" autoComplete="email" defaultValue={val("email")} required />
      </F>
      <F label="Mobile number" name="phone" error={err("phone")}>
        <input name="phone" type="tel" className="field" autoComplete="tel" defaultValue={val("phone")} required />
      </F>
      <F label="From" name="from" error={err("from")}>
        <select name="from" className="field" defaultValue={val("from") ?? cities[0]?.slug}>
          {cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
      </F>
      <F label="To" name="to" error={err("to")}>
        <select name="to" className="field" defaultValue={val("to") ?? cities.at(-1)?.slug}>
          {cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
      </F>
      <F label="Travel date" name="travelDate" error={err("travelDate")}>
        <input name="travelDate" type="date" className="field" defaultValue={val("travelDate")} required />
      </F>
      <F label="Return date (optional)" name="returnDate" error={err("returnDate")}>
        <input name="returnDate" type="date" className="field" defaultValue={val("returnDate")} />
      </F>
      <F label="Number of people" name="passengers" error={err("passengers")}>
        <input name="passengers" type="number" min={5} className="field" defaultValue={val("passengers") ?? "15"} required />
      </F>
      <F label="What’s the occasion? (optional)" name="tripPurpose">
        <select name="tripPurpose" className="field" defaultValue={val("tripPurpose") ?? ""}>
          <option value="">Choose one</option>
          {["School trip", "Church or faith group", "Corporate / team", "Wedding or celebration", "Sports team", "Other"].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </F>
      <div className="sm:col-span-2">
        <F label="Anything else we should know? (optional)" name="notes">
          <textarea name="notes" rows={4} className="field h-auto py-3" defaultValue={val("notes")} />
        </F>
      </div>

      {state.status === "error" && <p role="alert" className="text-sm text-danger sm:col-span-2">{state.message}</p>}

      <div className="sm:col-span-2">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Sending…" : "Send request"}
        </button>
      </div>
    </form>
  );
}

function F({ label, error, children }: { label: string; name: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-danger">{error}</span>}
    </label>
  );
}
