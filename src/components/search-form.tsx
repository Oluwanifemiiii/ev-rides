"use client";

import Form from "next/form";
import { useState, useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

type City = { slug: string; name: string };

type Props = {
  cities: City[];
  defaults?: { from?: string; to?: string; date?: string; passengers?: number };
  compact?: boolean;
};

/** Today's date in WAT as YYYY-MM-DD. */
function todayWat() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
}

export function SearchForm({ cities, defaults = {}, compact = false }: Props) {
  const [from, setFrom] = useState(defaults.from ?? cities[0]?.slug ?? "");
  const [to, setTo] = useState(defaults.to ?? cities.at(-1)?.slug ?? "");
  const [pickedDate, setDate] = useState(defaults.date ?? "");
  // Read on the client only, so the page shell can be prerendered.
  const minDate = useSyncExternalStore(noopSubscribe, todayWat, () => undefined);
  const date = pickedDate || minDate || "";

  const swap = () => {
    setFrom(to);
    setTo(from);
  };

  return (
    <Form action="/search" className={compact ? "" : "card p-5 shadow-[0_20px_50px_-30px_rgba(8,35,65,0.35)] sm:p-7"}>
      {!compact && (
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[21px] tracking-tight">Where are we taking you?</h2>
          <span className="text-xs text-muted">One way · Both directions</span>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_1fr_1fr_0.9fr_auto] lg:items-end">
        <div>
          <label htmlFor="from" className="label">From</label>
          <select id="from" name="from" className="field" value={from} onChange={(e) => setFrom(e.target.value)} required>
            {cities.map((c) => (
              <option key={c.slug} value={c.slug}>{c.name}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={swap}
          aria-label="Swap origin and destination"
          className="hidden size-12 items-center justify-center rounded-[9px] text-brand hover:bg-cream lg:flex"
        >
          <svg viewBox="0 0 20 20" className="size-5" aria-hidden>
            <path d="M4 7h11m0 0-3-3m3 3-3 3M16 13H5m0 0 3-3m-3 3 3 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="to" className="label">To</label>
            <button type="button" onClick={swap} className="mb-1.5 text-xs font-semibold text-brand lg:hidden">
              Swap ⇄
            </button>
          </div>
          <select id="to" name="to" className="field" value={to} onChange={(e) => setTo(e.target.value)} required>
            {cities.map((c) => (
              <option key={c.slug} value={c.slug} disabled={c.slug === from}>{c.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="date" className="label">Departure</label>
          <input id="date" name="date" type="date" className="field" value={date} min={minDate} onChange={(e) => setDate(e.target.value)} required />
        </div>

        <div>
          <label htmlFor="passengers" className="label">Passengers</label>
          <select id="passengers" name="passengers" className="field" defaultValue={defaults.passengers ?? 1}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>{n} passenger{n > 1 ? "s" : ""}</option>
            ))}
          </select>
        </div>

        <button type="submit" className="btn-primary sm:col-span-2 lg:col-span-1" disabled={from === to}>
          Find my ride
        </button>
      </div>

      {!compact && <p className="mt-4 text-xs text-muted">Choose your route, find a departure and pick your seat.</p>}
    </Form>
  );
}
