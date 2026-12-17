import { isDemoMode } from "@/lib/env";

/** Shown on every public page until live Paystack keys are configured. */
export function DemoBanner() {
  if (!isDemoMode()) return null;
  return (
    <div role="note" className="bg-amber-300 px-4 py-2 text-center text-sm font-medium text-ink print:hidden">
      <strong className="font-bold">Demo site:</strong> payments are in test mode. No real money is charged and tickets
      are not valid for travel.
    </div>
  );
}
