import Link from "next/link";

/**
 * Wordmark placeholder. Swap the <svg> for the operator's EV Mass Transit
 * logo file (public/brand/logo.png) once supplied.
 */
export function Logo({ tagline = "Intercity electric travel" }: { tagline?: string }) {
  return (
    <Link href="/" className="flex items-center gap-3" aria-label="EV Rides home">
      <svg viewBox="0 0 40 40" className="size-10 shrink-0" aria-hidden>
        <circle cx="20" cy="20" r="19" fill="#082341" />
        <path d="M22.5 8 12 22.5h7L17.5 32 28 17.5h-7L22.5 8Z" fill="#18c6eb" />
      </svg>
      <span className="leading-tight">
        <span className="block font-display text-xl font-bold tracking-tight text-ink">EV Rides</span>
        <span className="block text-[10px] font-medium tracking-[0.16em] text-muted uppercase">{tagline}</span>
      </span>
    </Link>
  );
}
