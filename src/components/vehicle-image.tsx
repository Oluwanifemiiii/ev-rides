/**
 * Placeholder vehicle illustrations. When the operator's UP brochure photos
 * are supplied, put them in public/brand/ and replace this component with
 * next/image pointing at /brand/up-minibus.png and /brand/up-van.png.
 */
export function VehicleImage({ kind, className = "" }: { kind: "minibus" | "van"; className?: string }) {
  const label = kind === "minibus" ? "UP electric minibus" : "UP electric van";
  return (
    <div
      role="img"
      aria-label={label}
      className={`relative flex items-end justify-center overflow-hidden bg-gradient-to-b from-[#dfeaf4] to-[#c4d6e6] ${className}`}
    >
      <svg viewBox="0 0 240 120" className="w-4/5 max-w-[320px] translate-y-[6%]" aria-hidden>
        {kind === "minibus" ? (
          <>
            <path d="M18 88V44c0-10 8-18 18-18h132c12 0 22 6 28 16l20 30c3 4 4 9 4 14v2H18Z" fill="#9aa9b5" />
            <path d="M30 40h40v22H30zM78 40h40v22H78zM126 40h36v22h-36z" fill="#2c3e50" opacity=".85" />
            <path d="M170 40h8c6 0 11 3 14 8l10 14h-32z" fill="#2c3e50" opacity=".85" />
            <path d="M18 74h202" stroke="#18c6eb" strokeWidth="3" />
          </>
        ) : (
          <>
            <path d="M18 88V40c0-8 6-14 14-14h120c10 0 18 5 24 13l24 32c3 4 4 8 4 13v4H18Z" fill="#a7c2b8" />
            <path d="M158 36h10c6 0 10 3 13 7l12 17h-35z" fill="#2c3e50" opacity=".85" />
            <path d="M18 74h186" stroke="#18c6eb" strokeWidth="3" />
          </>
        )}
        <circle cx="62" cy="90" r="15" fill="#1d2b36" />
        <circle cx="62" cy="90" r="6" fill="#c9d3db" />
        <circle cx={kind === "minibus" ? 182 : 168} cy="90" r="15" fill="#1d2b36" />
        <circle cx={kind === "minibus" ? 182 : 168} cy="90" r="6" fill="#c9d3db" />
      </svg>
    </div>
  );
}
