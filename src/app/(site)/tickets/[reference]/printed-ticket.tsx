import type { TicketBooking } from "@/lib/bookings";
import { env, isDemoMode } from "@/lib/env";
import { formatDate, formatDuration, formatTime } from "@/lib/format";
import { formatKobo } from "@/lib/money";

/**
 * The paper version of the ticket. Hidden on screen and shown only when
 * printing (or saving as PDF). Uses borders and dark text rather than
 * background colours, because browsers drop backgrounds when printing.
 */
export function PrintedTicket({ b }: { b: TicketBooking }) {
  const valid = b.status === "confirmed";
  const seats = b.seats.map((s) => s.seat).join(", ");
  const site = new URL(env().APP_URL).host;

  return (
    <div className="hidden text-[11pt] leading-snug text-black print:block">
      {/* Letterhead */}
      <div className="flex items-end justify-between border-b-2 border-black pb-3">
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 40 40" className="size-11" aria-hidden>
            <circle cx="20" cy="20" r="19" fill="#082341" />
            <path d="M22.5 8 12 22.5h7L17.5 32 28 17.5h-7L22.5 8Z" fill="#18c6eb" />
          </svg>
          <div>
            <p className="font-display text-[20pt] leading-none font-bold">EV Rides</p>
            <p className="mt-1 text-[8pt] tracking-[0.18em] uppercase">Intercity electric travel</p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-display text-[15pt] font-bold tracking-wide uppercase">Boarding pass</p>
          <p className="text-[9pt]">{valid ? "Confirmed booking" : "Not valid for travel"}</p>
        </div>
      </div>

      {isDemoMode() && (
        <p className="mt-4 border-2 border-dashed border-black px-4 py-2 text-center text-[11pt] font-bold uppercase">
          Demo ticket · test payment · not valid for travel
        </p>
      )}

      {!valid && (
        <p className="mt-4 border-2 border-black px-4 py-2 text-center text-[12pt] font-bold uppercase">
          Not valid for travel: this booking is {b.status === "cancellation_requested" ? "under review" : b.status.replace("_", " ")}
        </p>
      )}

      {/* Ticket with tear-off stub */}
      <div className="mt-6 flex break-inside-avoid rounded-[10pt] border-2 border-black">
        <div className="flex-1 p-[14pt]">
          <div className="flex items-start justify-between gap-6">
            <div>
              <p className="text-[8pt] tracking-[0.14em] uppercase">From</p>
              <p className="font-display text-[22pt] leading-tight font-bold">{b.from_city}</p>
            </div>
            <div className="flex flex-1 flex-col items-center pt-[14pt] text-[8pt]">
              <span className="mb-1">{formatDuration(b.departAt, b.arriveAt)}</span>
              <div className="relative h-0 self-stretch border-t border-black">
                <div className="absolute -top-[4pt] -right-px size-0 border-y-[3.5pt] border-l-[6pt] border-y-transparent border-l-black" />
              </div>
            </div>
            <div className="text-right">
              <p className="text-[8pt] tracking-[0.14em] uppercase">To</p>
              <p className="font-display text-[22pt] leading-tight font-bold">{b.to_city}</p>
            </div>
          </div>

          <div className="mt-[12pt] grid grid-cols-3 gap-[10pt] border-y border-black py-[10pt]">
            <Field label="Date" value={formatDate(b.departAt)} />
            <Field label="Departs" value={`${formatTime(b.departAt)} WAT`} big />
            <Field label="Arrives (approx.)" value={`${formatTime(b.arriveAt)} WAT`} big />
          </div>

          <div className="mt-[10pt] grid grid-cols-2 gap-[10pt]">
            <Field label="Board at" value={b.from_terminal} sub={b.from_address ?? undefined} />
            <Field label="Get off at" value={b.to_terminal} sub={b.to_address ?? undefined} />
          </div>

          <table className="mt-[12pt] w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-black text-[8pt] tracking-[0.14em] uppercase">
                <th className="py-[4pt] pr-4 font-semibold">Seat</th>
                <th className="py-[4pt] font-semibold">Passenger</th>
              </tr>
            </thead>
            <tbody>
              {b.seats.map((s) => (
                <tr key={s.seat} className="border-b border-black/30 last:border-0">
                  <td className="py-[5pt] pr-4 font-display text-[14pt] font-bold">{s.seat}</td>
                  <td className="py-[5pt] text-[12pt] font-semibold">{s.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Stub, kept by staff or the passenger */}
        <div className="flex w-[150pt] shrink-0 flex-col justify-between border-l-2 border-dashed border-black p-[14pt]">
          <div>
            <p className="text-[8pt] tracking-[0.14em] uppercase">Booking ref</p>
            <p className="font-mono text-[17pt] leading-tight font-bold tracking-wider">{b.reference}</p>
          </div>
          <div className="mt-[10pt] space-y-[6pt]">
            <Field label="Seat" value={seats} big />
            <Field label="Date" value={formatDate(b.departAt)} />
            <Field label="Departs" value={`${formatTime(b.departAt)} · ${b.from_city}`} />
          </div>
          <p className="mt-[10pt] text-[8pt] leading-tight">Show this pass or your booking reference at boarding.</p>
        </div>
      </div>

      {/* Payment and contact */}
      <div className="mt-[14pt] grid grid-cols-3 gap-[10pt] text-[9pt]">
        <Field label="Total paid" value={formatKobo(b.totalKobo)} />
        <Field label="Booked by" value={b.contact_email} sub={b.contact_phone} />
        <Field label="Need help?" value="Reply to your confirmation email" sub={`Quote ${b.reference}`} />
      </div>

      <div className="mt-[16pt] border-t border-black pt-[8pt] text-[8pt] leading-relaxed">
        <p>
          All times are West Africa Time (WAT). Arrival times are estimates and depend on traffic and road conditions.
          Travel is subject to the EV Rides passenger terms. Keep this pass private: the booking reference identifies your seats.
        </p>
        <p className="mt-[4pt] font-semibold">EV Rides is operated by EV Mass Transit Solutions Limited · {site}</p>
      </div>
    </div>
  );
}

function Field({ label, value, sub, big }: { label: string; value: string; sub?: string; big?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[8pt] tracking-[0.14em] uppercase">{label}</p>
      <p className={`font-semibold break-words ${big ? "font-display text-[15pt] leading-tight font-bold" : "text-[11pt]"}`}>{value}</p>
      {sub && <p className="text-[9pt] break-words">{sub}</p>}
    </div>
  );
}
