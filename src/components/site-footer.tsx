import Link from "next/link";
import { Logo } from "./logo";

export function SiteFooter() {
  return (
    <footer className="print:hidden mt-20 border-t border-line bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-4">
          <Logo tagline="Operated by EV Mass Transit Solutions Limited" />
          <p className="text-sm text-muted">Electric journeys. Human connections.</p>
        </div>
        <nav aria-label="Travel" className="space-y-2.5 text-sm">
          <p className="eyebrow text-muted">Travel</p>
          <Link href="/#book" className="block hover:text-brand">Book a seat</Link>
          <Link href="/group" className="block hover:text-brand">Group journeys</Link>
          <Link href="/fleet" className="block hover:text-brand">The fleet</Link>
        </nav>
        <nav aria-label="Support" className="space-y-2.5 text-sm">
          <p className="eyebrow text-muted">Support</p>
          <Link href="/help" className="block hover:text-brand">Help &amp; travel information</Link>
          <Link href="/terms" className="block hover:text-brand">Passenger terms</Link>
          <Link href="/privacy" className="block hover:text-brand">Privacy notice</Link>
        </nav>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-muted sm:px-6">
          © EV Mass Transit Solutions Limited. Fares and timetables shown are subject to operator confirmation.
        </p>
      </div>
    </footer>
  );
}
