import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MAX_PASSENGERS, getSeatMap } from "@/lib/trips";
import { BookingFlow } from "./booking-flow";

export const metadata: Metadata = { title: "Choose your seats" };

export default function BookPage(props: PageProps<"/book/[tripId]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Suspense fallback={<div className="card h-[520px] animate-pulse" aria-busy="true" />}>
        <Booking {...props} />
      </Suspense>
    </div>
  );
}

async function Booking({ params, searchParams }: PageProps<"/book/[tripId]">) {
  const [{ tripId }, sp] = await Promise.all([params, searchParams]);
  const from = typeof sp.from === "string" ? sp.from : "";
  const to = typeof sp.to === "string" ? sp.to : "";
  const passengers = Math.min(MAX_PASSENGERS, Math.max(1, Number(sp.passengers) || 1));

  const map = await getSeatMap(tripId, from, to);
  if (!map) notFound();

  const backHref = `/search?${new URLSearchParams({
    from,
    to,
    passengers: String(passengers),
    date: new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(map.trip.departAt),
  })}`;

  return (
    <>
      <Link href={backHref} className="text-sm font-semibold text-brand hover:underline">
        ← Back to departures
      </Link>
      <BookingFlow map={map} from={from} to={to} passengers={passengers} />
    </>
  );
}
