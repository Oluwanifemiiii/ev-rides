import Link from "next/link";
import { SearchForm } from "@/components/search-form";
import { VehicleImage } from "@/components/vehicle-image";
import { getCities } from "@/lib/trips";

const benefits = [
  { n: "01", title: "A seat that’s yours", body: "Window or aisle? Choose your available seat before you check out." },
  { n: "02", title: "Three cities. Connected.", body: "Book the full corridor or just your leg, with clear boarding and drop-off details." },
  { n: "03", title: "Keep it simple", body: "One booking summary, a digital ticket in your inbox and your journey details in one place." },
];

export default async function HomePage() {
  const cities = await getCities();

  return (
    <>
      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-8">
        <div className="relative overflow-hidden rounded-[var(--radius-hero)] bg-[linear-gradient(125deg,#071c38_15%,#0a3761_70%,#075e8b)] px-6 py-12 text-white sm:px-12 sm:py-16">
          <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
            <div>
              <p className="eyebrow text-sky">Electric travel. Real connections.</p>
              <h1 className="mt-5 text-[44px] leading-[1.02] tracking-[-2px] sm:text-[56px] sm:tracking-[-3px]">
                Your journey.
                <br />
                <span className="text-sky">Recharged.</span>
              </h1>
              <p className="mt-6 max-w-md text-lg leading-relaxed text-white/85">
                Lagos. Ogbomoso. Ilorin.
                <br />
                Choose your seat and make your next city-to-city journey an electric one.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {["Electric comfort", "Your seat, your choice"].map((t) => (
                  <span key={t} className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium">
                    {t}
                  </span>
                ))}
              </div>
            </div>

            <div className="relative pb-10 sm:pb-14">
              <div className="overflow-hidden rounded-2xl border border-white/15 shadow-2xl">
                <VehicleImage kind="minibus" preload sizes="(min-width: 1024px) 520px, 100vw" className="aspect-[16/11]" position="center 65%" />
                <div className="absolute bottom-10 left-0 rounded-bl-2xl bg-gradient-to-t from-ink/80 to-transparent px-5 pt-10 pb-4 sm:bottom-14">
                  <p className="eyebrow text-white">UP Minibus</p>
                  <p className="text-xs text-white/80">Electric passenger travel</p>
                </div>
              </div>
              <div className="absolute right-0 bottom-0 w-44 overflow-hidden rounded-2xl border border-white/20 bg-white text-ink shadow-xl sm:-right-4 sm:w-52">
                <VehicleImage kind="van" sizes="208px" className="aspect-[16/10]" position="center 72%" />
                <div className="px-3.5 py-3">
                  <p className="eyebrow">UP Van</p>
                  <p className="text-xs text-muted">Electric logistics</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Search */}
      <section id="book" className="relative z-10 mx-auto -mt-6 max-w-6xl scroll-mt-24 px-4 sm:px-6">
        <SearchForm cities={cities} />
      </section>

      {/* Fleet */}
      <section className="mx-auto mt-20 grid max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-[0.9fr_1fr_1fr]">
        <div>
          <p className="eyebrow text-ink">Meet the UP range</p>
          <h2 className="mt-4 text-3xl leading-tight tracking-tight">
            Electric vehicles.
            <br />
            Real possibilities.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-muted">
            Passenger journeys and commercial logistics, with EV Mass Transit.
          </p>
          <p className="mt-4 text-xs text-muted">* Manufacturer figure for DC charging from 30–80%; varies with conditions.</p>
        </div>
        <Link href="/fleet#minibus" className="card group block overflow-hidden transition hover:border-brand">
          <VehicleImage kind="minibus-outdoor" sizes="(min-width: 1024px) 360px, 100vw" className="aspect-[16/10]" />
          <div className="p-5">
            <h3 className="text-lg">UP Minibus</h3>
            <p className="mt-1.5 text-sm text-muted">Our passenger vehicle for the Lagos–Ogbomoso–Ilorin service.</p>
            <p className="mt-3 text-sm">
              <strong>7–14 seats</strong> · rear A/C · <strong>22-min</strong> fast charge*
            </p>
            <span className="mt-4 inline-block text-sm font-semibold text-brand group-hover:underline">See the minibus →</span>
          </div>
        </Link>
        <Link href="/fleet#van" className="card group block overflow-hidden transition hover:border-brand">
          <VehicleImage kind="van" sizes="(min-width: 1024px) 360px, 100vw" className="aspect-[16/10]" position="center 72%" />
          <div className="p-5">
            <h3 className="text-lg">UP VAN</h3>
            <p className="mt-1.5 text-sm text-muted">Electric cargo transport for business and logistics. Not a passenger vehicle.</p>
            <p className="mt-3 text-sm">
              Up to <strong>340 km</strong> range · <strong>1,550 kg</strong> payload
            </p>
            <span className="mt-4 inline-block text-sm font-semibold text-brand group-hover:underline">See the van →</span>
          </div>
        </Link>
      </section>

      {/* Experience */}
      <section id="experience" className="mx-auto mt-24 grid max-w-6xl scroll-mt-24 gap-10 px-4 sm:px-6 lg:grid-cols-[0.9fr_2fr]">
        <div>
          <p className="eyebrow text-ink">The journey matters</p>
          <h2 className="mt-4 text-3xl leading-tight tracking-tight">
            Arrive with a little
            <br />
            more in your tank.
          </h2>
        </div>
        <div className="grid gap-8 sm:grid-cols-3">
          {benefits.map((b) => (
            <div key={b.n}>
              <span className="flex size-9 items-center justify-center rounded-full bg-sky-soft text-xs font-bold text-brand">{b.n}</span>
              <h3 className="mt-4 text-lg">{b.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{b.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Groups */}
      <section className="mx-auto mt-24 max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-8 rounded-[var(--radius-hero)] bg-[linear-gradient(125deg,#071c38_15%,#0a3761_80%)] px-6 py-12 text-white sm:px-12 md:flex-row md:items-center">
          <div>
            <p className="eyebrow text-white/80">Travel together</p>
            <h2 className="mt-4 text-3xl leading-tight tracking-tight sm:text-[34px]">
              Your next group trip,
              <br />
              with an electric twist.
            </h2>
            <p className="mt-5 text-sm text-white/80">Schools, teams, churches and celebrations. Tell us what you have in mind.</p>
          </div>
          <Link href="/group" className="btn-sky shrink-0">
            Plan a group journey
          </Link>
        </div>
      </section>
    </>
  );
}
