const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

/** 2200000 → "₦22,000" */
export function formatKobo(kobo: number): string {
  return naira.format(kobo / 100);
}

export const nairaToKobo = (naira: number) => Math.round(naira * 100);
