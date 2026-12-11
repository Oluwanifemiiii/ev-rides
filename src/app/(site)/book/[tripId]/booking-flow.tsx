"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { checkoutSchema } from "@/lib/checkout-schema";
import { formatDate, formatTime, plural } from "@/lib/format";
import { formatKobo } from "@/lib/money";
import type { SeatMap, SeatState } from "@/lib/trips";
import { startCheckout } from "../actions";

type Step = "seats" | "details" | "review";
type Passenger = { name: string; emergencyPhone: string };
type Errors = Record<string, string>;

const steps: { id: Step; label: string }[] = [
  { id: "seats", label: "Seats" },
  { id: "details", label: "Passengers" },
  { id: "review", label: "Checkout" },
];

export function BookingFlow({ map, from, to, passengers: count }: { map: SeatMap; from: string; to: string; passengers: number }) {
  const { trip } = map;
  const [step, setStep] = useState<Step>("seats");
  const [selected, setSelected] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [people, setPeople] = useState<Passenger[]>(() => Array.from({ length: count }, () => ({ name: "", emergencyPhone: "" })));
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<{ tone: "error"; text: string } | null>(null);
  const [seatNotice, setSeatNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const total = trip.fareKobo * count;
  const seatsDone = selected.length === count;

  const toggleSeat = (seat: SeatState) => {
    if (seat.status !== "available") return;
    setSelected((cur) => {
      if (cur.includes(seat.label)) return cur.filter((s) => s !== seat.label);
      if (cur.length >= count) return [...cur.slice(1), seat.label]; // swap oldest pick
      return [...cur, seat.label];
    });
  };

  const payload = (accept = acceptTerms) => ({
    tripId: trip.tripId,
    from,
    to,
    email,
    phone,
    acceptTerms: accept as true,
    passengers: selected.map((seat, i) => ({ seat, ...people[i] })),
  });

  const validateDetails = () => {
    const result = checkoutSchema.safeParse(payload(true));
    if (result.success) {
      setErrors({});
      return true;
    }
    const next: Errors = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join(".");
      next[key] ??= issue.message;
    }
    setErrors(next);
    return false;
  };

  const submit = () => {
    setNotice(null);
    if (!acceptTerms) {
      setErrors({ acceptTerms: "Please accept the passenger terms" });
      return;
    }
    setErrors({});
    startTransition(async () => {
      const res = await startCheckout(payload());
      if (res.ok) {
        window.location.href = res.redirectUrl;
      } else if (res.code === "seat_taken") {
        // Fetch the fresh seat map and send them back to choose again.
        setSelected([]);
        setStep("seats");
        setSeatNotice(res.message);
        router.refresh();
      } else {
        setNotice({ tone: "error", text: res.message });
      }
    });
  };

  const setPerson = (i: number, patch: Partial<Passenger>) =>
    setPeople((cur) => cur.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  return (
    <div className="mt-5 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
      <section className="card p-5 sm:p-8">
        <ol className="flex flex-wrap gap-x-2 text-[11px] font-semibold tracking-[0.14em] text-muted uppercase" aria-label="Booking steps">
          {steps.map((s, i) => {
            const idx = steps.findIndex((x) => x.id === step);
            return (
              <li key={s.id} className={i === idx ? "text-ink" : ""} aria-current={i === idx ? "step" : undefined}>
                {s.label}
                {i < idx && " ✓"}
                {i < steps.length - 1 && <span className="ml-2">·</span>}
              </li>
            );
          })}
        </ol>

        {step === "seats" && (
          <>
            <h1 className="mt-3 text-[28px] tracking-tight sm:text-[32px]">Make yourself comfortable.</h1>
            <p className="mt-2 text-sm text-muted">
              Choose {plural(count, "seat")} for {trip.fromCity} to {trip.toCity}.
            </p>
            {seatNotice && (
              <p role="alert" className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-danger">
                {seatNotice}
              </p>
            )}
            <SeatGrid map={map} selected={selected} onToggle={toggleSeat} />
          </>
        )}

        {step === "details" && (
          <>
            <h1 className="mt-3 text-[28px] tracking-tight sm:text-[32px]">Who’s coming along?</h1>
            <p className="mt-2 text-sm text-muted">We’ll send your e-ticket to the email below.</p>

            <fieldset className="mt-6 grid gap-4 sm:grid-cols-2">
              <legend className="mb-3 text-sm font-bold">Booking contact</legend>
              <Field label="Email for ticket" error={errors.email}>
                <input type="email" autoComplete="email" className="field" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label="Mobile number" error={errors.phone}>
                <input type="tel" autoComplete="tel" className="field" placeholder="0803 000 0000" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
            </fieldset>

            {selected.map((seat, i) => (
              <fieldset key={seat} className="mt-6 grid gap-4 border-t border-line pt-6 sm:grid-cols-2">
                <legend className="mb-3 text-sm font-bold">
                  Passenger {i + 1} · Seat {seat}
                </legend>
                <Field label="Full name" error={errors[`passengers.${i}.name`]}>
                  <input className="field" autoComplete={i === 0 ? "name" : "off"} value={people[i].name} onChange={(e) => setPerson(i, { name: e.target.value })} />
                </Field>
                <Field label="Emergency contact number" error={errors[`passengers.${i}.emergencyPhone`]} hint="Someone not travelling with you">
                  <input type="tel" className="field" value={people[i].emergencyPhone} onChange={(e) => setPerson(i, { emergencyPhone: e.target.value })} />
                </Field>
              </fieldset>
            ))}
            {errors.passengers && <p className="mt-4 text-sm text-danger">{errors.passengers}</p>}

            <div className="mt-8 flex flex-wrap gap-3">
              <button type="button" className="btn-primary" onClick={() => validateDetails() && setStep("review")}>
                Review booking
              </button>
              <button type="button" className="btn-ghost" onClick={() => setStep("seats")}>
                Back to seats
              </button>
            </div>
          </>
        )}

        {step === "review" && (
          <>
            <h1 className="mt-3 text-[28px] tracking-tight sm:text-[32px]">One last look.</h1>
            <dl className="mt-6 divide-y divide-line rounded-xl border border-line text-sm">
              {selected.map((seat, i) => (
                <div key={seat} className="flex justify-between gap-4 px-4 py-3">
                  <dt className="text-muted">Seat {seat}</dt>
                  <dd className="text-right font-semibold">{people[i].name}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-4 px-4 py-3">
                <dt className="text-muted">Ticket sent to</dt>
                <dd className="text-right font-semibold break-all">{email}</dd>
              </div>
              <div className="flex justify-between gap-4 px-4 py-3">
                <dt className="text-muted">Boarding</dt>
                <dd className="text-right">{trip.fromTerminal}{trip.fromAddress ? `, ${trip.fromAddress}` : ""}</dd>
              </div>
              <div className="flex justify-between gap-4 px-4 py-3">
                <dt className="text-muted">Drop-off</dt>
                <dd className="text-right">{trip.toTerminal}{trip.toAddress ? `, ${trip.toAddress}` : ""}</dd>
              </div>
            </dl>

            <label className="mt-6 flex gap-3 text-sm">
              <input type="checkbox" className="mt-0.5 size-4 accent-brand" checked={acceptTerms}
                onChange={(e) => {
                  setAcceptTerms(e.target.checked);
                  if (e.target.checked) setErrors((cur) => Object.fromEntries(Object.entries(cur).filter(([k]) => k !== "acceptTerms")));
                }}
              />
              <span>
                I agree to the{" "}
                <Link href="/terms" target="_blank" className="font-semibold text-brand underline">passenger terms</Link> and{" "}
                <Link href="/privacy" target="_blank" className="font-semibold text-brand underline">privacy notice</Link>.
              </span>
            </label>
            {errors.acceptTerms && <p className="mt-2 text-sm text-danger">{errors.acceptTerms}</p>}

            {notice && (
              <p role="alert" className="mt-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-danger">
                {notice.text}
              </p>
            )}

            <div className="mt-8 flex flex-wrap gap-3">
              <button type="button" className="btn-primary" onClick={submit} disabled={pending}>
                {pending ? "Reserving your seats…" : `Pay ${formatKobo(total)} securely`}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setStep("details")}>
                Edit passengers
              </button>
            </div>
            <p className="mt-3 text-xs text-muted">You’ll be taken to Paystack to pay by card, bank transfer or USSD.</p>
          </>
        )}
      </section>

      <aside className="h-fit rounded-[var(--radius-card)] bg-panel p-6 lg:sticky lg:top-24">
        <h2 className="text-lg">Your journey</h2>
        <p className="mt-3 text-sm font-semibold">
          {trip.fromCity} → {trip.toCity}
        </p>
        <p className="text-sm text-muted">
          {formatDate(trip.departAt)} · {formatTime(trip.departAt)} WAT
        </p>
        {trip.via.length > 0 && <p className="text-sm text-muted">via {trip.via.join(", ")}</p>}

        <p className="mt-4 text-sm">
          Selected: <strong>{selected.length ? selected.join(", ") : "Choose your seats"}</strong>
        </p>
        <p className="mt-1 text-xs text-muted">
          {plural(count, "passenger")} × {formatKobo(trip.fareKobo)}
        </p>

        <div className="mt-5 flex items-center justify-between border-t border-line pt-5">
          <span className="font-display text-lg font-bold">Total</span>
          <span className="font-display text-2xl font-bold">{formatKobo(total)}</span>
        </div>

        {step === "seats" && (
          <>
            <button type="button" className="btn-primary mt-5 w-full" disabled={!seatsDone} onClick={() => setStep("details")}>
              Continue with {count > 1 ? "these seats" : "this seat"}
            </button>
            {!seatsDone && (
              <p className="mt-2 text-center text-xs text-muted">
                {plural(count - selected.length, "more seat")} to choose
              </p>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

function SeatGrid({ map, selected, onToggle }: { map: SeatMap; selected: string[]; onToggle: (s: SeatState) => void }) {
  return (
    <div className="mt-6 flex flex-col items-start gap-4 sm:flex-row sm:items-end">
      <div className="rounded-[28px] border-2 border-line bg-white p-4 pt-3">
        <p className="mb-3 border-b border-dashed border-line pb-2 text-right text-[11px] font-medium tracking-wide text-muted uppercase">
          Front · Driver
        </p>
        <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${map.cols}, 3rem)`, gridTemplateRows: `repeat(${map.rows}, 3rem)` }}>
          {map.seats.map((seat) => {
            const isSelected = selected.includes(seat.label);
            const taken = seat.status !== "available";
            return (
              <button
                key={seat.label}
                type="button"
                onClick={() => onToggle(seat)}
                disabled={taken}
                aria-pressed={isSelected}
                aria-label={`Seat ${seat.label}${taken ? ", unavailable" : ""}${seat.kind ? `, ${seat.kind}` : ""}`}
                style={{ gridRow: seat.row + 1, gridColumn: seat.col + 1 }}
                className={`rounded-lg border-b-4 text-sm font-semibold transition-colors ${
                  taken
                    ? "cursor-not-allowed border-line bg-line/60 text-muted"
                    : isSelected
                      ? "border-ink bg-brand text-white"
                      : "border-brand/40 bg-sky-soft text-ink hover:bg-sky/30"
                }`}
              >
                {seat.label}
              </button>
            );
          })}
        </div>
      </div>
      <ul className="space-y-2 text-xs text-muted">
        <li className="flex items-center gap-2"><span className="size-4 rounded bg-sky-soft ring-1 ring-brand/40" /> Available</li>
        <li className="flex items-center gap-2"><span className="size-4 rounded bg-brand" /> Your pick</li>
        <li className="flex items-center gap-2"><span className="size-4 rounded bg-line" /> Taken</li>
      </ul>
    </div>
  );
}

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-danger">{error}</span> : hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
