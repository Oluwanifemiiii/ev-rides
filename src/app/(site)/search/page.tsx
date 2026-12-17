import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SearchForm } from "@/components/search-form";
import { VehicleImage } from "@/components/vehicle-image";
import { formatDuration, formatTime, formatYmd, plural } from "@/lib/format";
import { formatKobo } from "@/lib/money";
import { getCities, parseSearch, searchTrips, type SearchInput, type TripOption } from "@/lib/trips";

export const metadata: Metadata = { title: "Find your departure" };

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Suspense fallback={<ResultsSkeleton />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const [params, cities] = await Promise.all([searchParams, getCities()]);
  const parsed = parseSearch(params);

  if (!parsed.success) {
    return (
      <>
        <div className="card p-5 sm:p-6">
          <SearchForm cities={cities} compact />
        </div>
        <p className="mt-8 text-muted">Choose where you’re leaving from, where you’re going and a travel date.</p>
      </>
    );
  }

  const search = parsed.data;
  const trips = await searchTrips(search);
  const name = (slug: string) => cities.find((c) => c.slug === slug)?.name ?? slug;

  return (
    <>
      <div className="card p-5 sm:p-6">
        <SearchForm cities={cities} defaults={search} compact />
      </div>

      <div className="mt-10">
        <p className="eyebrow text-muted">Find your departure</p>
        <h1 className="mt-2 text-3xl tracking-tight">
          {name(search.from)} to {name(search.to)}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {formatYmd(search.date)} · {plural(search.passengers, "passenger")} · All times WAT
        </p>
      </div>

      {trips.length === 0 ? (
        <NoTrips search={search} />
      ) : (
        <ul className="mt-6 space-y-4">
          {trips.map((trip) => (
            <li key={trip.tripId}>
              <TripCard trip={trip} search={search} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function TripCard({ trip, search }: { trip: TripOption; search: SearchInput }) {
  const soldOut = trip.seatsLeft < search.passengers;
  const href = `/book/${trip.tripId}?${new URLSearchParams({ from: search.from, to: search.to, passengers: String(search.passengers) })}`;

  return (
    <article className="card grid gap-5 p-4 sm:grid-cols-[150px_1fr_auto] sm:items-center sm:p-5">
      <VehicleImage kind="minibus" sizes="160px" className="hidden aspect-[4/3] rounded-xl sm:block" />

      <div>
        <span className="chip">Electric minibus · {trip.totalSeats} seats</span>
        <div className="mt-3 flex items-center gap-3">
          <div>
            <p className="font-display text-2xl font-bold">{formatTime(trip.departAt)}</p>
            <p className="text-xs text-muted">{trip.fromCity}</p>
          </div>
          <div className="flex min-w-16 flex-1 flex-col items-center text-[11px] text-muted sm:max-w-40">
            <span>{formatDuration(trip.departAt, trip.arriveAt)}</span>
            <span className="my-1 h-px w-full bg-line" />
            <span>{trip.via.length ? `via ${trip.via.join(", ")}` : "Direct"}</span>
          </div>
          <div>
            <p className="font-display text-2xl font-bold">{formatTime(trip.arriveAt)}</p>
            <p className="text-xs text-muted">{trip.toCity}</p>
          </div>
        </div>
        <p className="mt-3 text-xs text-muted">
          Boards at {trip.fromTerminal} · Air-conditioned cabin
        </p>
        <p className={`mt-1 text-xs font-semibold ${trip.seatsLeft <= 3 ? "text-warn" : "text-brand"}`}>
          {trip.seatsLeft === 0 ? "Sold out" : `${plural(trip.seatsLeft, "seat")} left`}
        </p>
      </div>

      <div className="flex items-center justify-between gap-4 border-t border-line pt-4 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
        <div className="sm:text-right">
          <p className="font-display text-2xl font-bold">{formatKobo(trip.fareKobo)}</p>
          <p className="text-xs text-muted">per passenger</p>
        </div>
        {soldOut ? (
          <span className="btn-ghost pointer-events-none opacity-50">Not enough seats</span>
        ) : (
          <Link href={href} className="btn-primary">
            Choose seats
          </Link>
        )}
      </div>
    </article>
  );
}

function addDays(ymd: string, n: number) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function NoTrips({ search }: { search: SearchInput }) {
  const next = [1, 2, 3].map((n) => addDays(search.date, n));
  return (
    <div className="card mt-6 p-8 text-center">
      <h2 className="text-xl">No departures left on this date</h2>
      <p className="mt-2 text-sm text-muted">Try another day:</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {next.map((d) => (
          <Link key={d} href={`/search?${new URLSearchParams({ ...search, passengers: String(search.passengers), date: d })}`} className="btn-ghost h-10 text-sm">
            {formatYmd(d)}
          </Link>
        ))}
      </div>
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Loading departures">
      <div className="card h-28" />
      <div className="mt-10 h-8 w-64 rounded bg-line" />
      <div className="mt-6 space-y-4">
        <div className="card h-40" />
        <div className="card h-40" />
      </div>
    </div>
  );
}
