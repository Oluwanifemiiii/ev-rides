import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import interiorGrey from "@/assets/vehicles/up-minibus-interior-grey.jpg";
import interiorLeather from "@/assets/vehicles/up-minibus-interior-leather.jpg";
import van10s from "@/assets/vehicles/up-van-10s.png";
import van7s from "@/assets/vehicles/up-van-7s.png";
import van9s from "@/assets/vehicles/up-van-9s.png";
import { VehicleImage } from "@/components/vehicle-image";
import { minibus, van } from "@/lib/fleet";

export const metadata: Metadata = {
  title: "The fleet",
  description: "The electric UP Minibus we travel in, and the UP VAN for electric logistics: seats, charging, range and specifications.",
};

const vanImages = { "7s": van7s, "9s": van9s, "10s": van10s };

function Stats({ items }: { items: { value: string; unit: string; label: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
      {items.map((s) => (
        <div key={s.label} className="border-l-2 border-sky pl-4">
          <dt className="sr-only">{s.label}</dt>
          <dd>
            <span className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">{s.value}</span>
            <span className="ml-1 text-sm font-semibold text-brand">{s.unit}</span>
            <p className="mt-1 text-xs leading-snug text-muted">{s.label}</p>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Checklist({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h3 className="text-base">{title}</h3>
      <ul className="mt-3 space-y-2.5 text-sm text-ink/85">
        {items.map((i) => (
          <li key={i} className="flex gap-2.5">
            <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden>
              <path d="M5 10.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {i}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function FleetPage() {
  return (
    <>
      {/* Intro */}
      <section className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
        <p className="eyebrow text-ink">The UP range</p>
        <h1 className="mt-4 max-w-2xl text-4xl leading-[1.05] tracking-tight sm:text-5xl">
          Fully electric. Built for the road between cities.
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
          You travel in the UP Minibus. Its sibling, the UP VAN, carries cargo for business and logistics.
        </p>
        <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-2">
          <a href="#minibus" className="chip">UP Minibus</a>
          <a href="#van" className="chip">UP VAN</a>
        </nav>
      </section>

      {/* Minibus */}
      <section id="minibus" className="mx-auto mt-12 max-w-6xl scroll-mt-24 px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-[var(--radius-hero)]">
          <VehicleImage kind="minibus" preload sizes="(min-width: 1152px) 1104px, 100vw" className="aspect-[4/3] sm:aspect-[21/9]" position="center 62%" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/90 via-ink/55 to-transparent px-6 pt-24 pb-6 text-white sm:px-10 sm:pb-8">
            <p className="eyebrow text-white/90">Passenger service</p>
            <h2 className="mt-2 text-3xl tracking-tight sm:text-4xl">UP Minibus</h2>
            <p className="mt-1 text-white/85">{minibus.tagline}</p>
          </div>
        </div>

        <div className="mt-10">
          <Stats items={minibus.stats} />
        </div>

        <div className="mt-14 grid gap-10 lg:grid-cols-[1fr_1.1fr]">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-1">
            <Checklist title="Comfort on board" items={minibus.comfort} />
            <Checklist title="Safety" items={minibus.safety} />
          </div>
          <div className="grid grid-cols-[1fr_1.15fr] gap-3 self-start">
            <figure className="relative row-span-2 overflow-hidden rounded-2xl">
              <Image src={interiorGrey} alt="Minibus cabin with rows of grey seats and seat belts" placeholder="blur" sizes="(min-width: 1024px) 25vw, 45vw" className="h-full w-full object-cover" />
            </figure>
            <figure className="relative overflow-hidden rounded-2xl">
              <Image src={interiorLeather} alt="Minibus cabin with tan leather seats and a wood-effect floor" placeholder="blur" sizes="(min-width: 1024px) 30vw, 55vw" className="h-full w-full object-cover" />
            </figure>
            <figure className="relative overflow-hidden rounded-2xl">
              <VehicleImage kind="minibus-outdoor" sizes="(min-width: 1024px) 30vw, 55vw" className="aspect-[3/2]" />
            </figure>
            <figcaption className="col-span-2 text-xs text-muted">Interiors shown in two of the available trims. Seat layouts vary.</figcaption>
          </div>
        </div>

        <details className="card group mt-12 overflow-hidden">
          <summary className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 font-semibold sm:px-6">
            Full UP Minibus specifications
            <span className="text-brand transition group-open:rotate-45" aria-hidden>+</span>
          </summary>
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="bg-cream">
                  <th className="px-5 py-3 font-semibold sm:px-6"><span className="sr-only">Specification</span></th>
                  {minibus.configurations.map((c) => (
                    <th key={c} scope="col" className="px-4 py-3 font-semibold">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {minibus.specs.map((row) =>
                  "group" in row ? (
                    <tr key={row.group}>
                      <th colSpan={4} scope="colgroup" className="px-5 pt-5 pb-2 text-xs font-semibold tracking-wide text-brand uppercase sm:px-6">{row.group}</th>
                    </tr>
                  ) : (
                    <tr key={row.label} className="border-t border-line">
                      <th scope="row" className="px-5 py-2.5 font-normal text-muted sm:px-6">{row.label}</th>
                      {row.values.map((v, i) => <td key={i} className="px-4 py-2.5">{v}</td>)}
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        </details>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <Link href="/#book" className="btn-primary">Book a seat</Link>
          <Link href="/group" className="font-semibold text-brand">Hire one for your group →</Link>
        </div>
      </section>

      {/* Van */}
      <section id="van" className="mt-24 scroll-mt-24 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.2fr]">
            <div>
              <p className="eyebrow text-ink">Electric logistics</p>
              <h2 className="mt-3 text-3xl tracking-tight sm:text-4xl">UP VAN</h2>
              <p className="mt-4 max-w-md leading-relaxed text-muted">
                A fully electric cargo van in three sizes, for deliveries and business transport. It carries goods, not passengers.
              </p>
              <span className="chip mt-5">Cargo vehicle · 2 seats incl. driver</span>
            </div>
            <VehicleImage kind="van" sizes="(min-width: 1024px) 600px, 100vw" className="aspect-[3/2] rounded-[var(--radius-hero)]" position="center 70%" />
          </div>

          <div className="mt-12">
            <Stats items={van.stats} />
          </div>

          <div className="mt-14 grid gap-4 sm:grid-cols-3">
            {van.models.map((m) => (
              <article key={m.name} className="card overflow-hidden">
                <div className="bg-cream px-4 pt-4">
                  <Image src={vanImages[m.image]} alt={`${m.name} side view`} placeholder="blur" sizes="(min-width: 640px) 33vw, 100vw" className="h-auto w-full" />
                </div>
                <div className="p-5">
                  <h3 className="text-lg">{m.name}</h3>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <div><dt className="text-xs text-muted">Cargo space</dt><dd className="font-semibold">{m.cargo}</dd></div>
                    <div><dt className="text-xs text-muted">Payload</dt><dd className="font-semibold">{m.payload}</dd></div>
                    <div><dt className="text-xs text-muted">Range (WLTP)</dt><dd className="font-semibold">{m.range}</dd></div>
                    <div><dt className="text-xs text-muted">Length</dt><dd className="font-semibold">{m.length}</dd></div>
                  </dl>
                </div>
              </article>
            ))}
          </div>

          <div className="mt-12 max-w-3xl">
            <Checklist title="Built for the working day" items={van.features} />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 text-xs leading-relaxed text-muted sm:px-6">
        <p>
          * Charging times are the manufacturer’s figures and vary with conditions. Specifications are from the manufacturer’s product sheets
          for vehicles built on the U POWER platform by Kinglong and Shaolin. UP VAN figures are for the China-market version; the
          specification of vehicles in Nigeria may differ.
        </p>
      </section>
    </>
  );
}
