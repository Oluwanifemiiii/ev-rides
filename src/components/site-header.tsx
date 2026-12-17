import Link from "next/link";
import { Logo } from "./logo";

const nav = [
  { href: "/#book", label: "Book a seat" },
  { href: "/group", label: "Groups" },
  { href: "/fleet", label: "The fleet" },
  { href: "/#experience", label: "The experience" },
  { href: "/help", label: "Help" },
];

export function SiteHeader() {
  return (
    <header className="print:hidden sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-7 text-sm font-semibold md:flex">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="text-ink hover:text-brand">
              {item.label}
            </Link>
          ))}
        </nav>
        <span className="hidden rounded-full border border-line bg-cream px-3 py-1.5 text-xs font-medium text-ink lg:inline">
          Lagos · Ogbomoso · Ilorin
        </span>
        <details className="relative md:hidden">
          <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-lg border border-line" aria-label="Menu">
            <svg viewBox="0 0 20 20" className="size-5" aria-hidden>
              <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </summary>
          <nav aria-label="Mobile" className="absolute right-0 mt-2 w-52 rounded-xl border border-line bg-white p-2 shadow-lg">
            {nav.map((item) => (
              <Link key={item.href} href={item.href} className="block rounded-lg px-3 py-2.5 text-sm font-semibold hover:bg-cream">
                {item.label}
              </Link>
            ))}
          </nav>
        </details>
      </div>
    </header>
  );
}
