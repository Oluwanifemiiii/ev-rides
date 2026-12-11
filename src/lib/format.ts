/** All customer-facing times are shown in West Africa Time. */
const TZ = "Africa/Lagos";

const time = new Intl.DateTimeFormat("en-NG", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const longDate = new Intl.DateTimeFormat("en-NG", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" });

export const formatTime = (d: Date) => time.format(d);
export const formatDate = (d: Date) => longDate.format(d);

/** "2026-12-12" → "Sat, 12 Dec 2026" (date-only strings are treated as WAT dates). */
export function formatYmd(ymd: string) {
  return longDate.format(new Date(`${ymd}T12:00:00+01:00`));
}

export function formatDuration(from: Date, to: Date) {
  const mins = Math.round((to.getTime() - from.getTime()) / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Today's date in WAT as "YYYY-MM-DD". */
export const todayYmd = () => ymd.format(new Date());

/** A Date as "YYYY-MM-DD" in WAT. */
export const toYmd = (d: Date) => ymd.format(d);

/** "2026-12-12" plus n days. */
export function addDays(ymdStr: string, n: number) {
  const d = new Date(`${ymdStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const dateTime = new Intl.DateTimeFormat("en-NG", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });

/** "12 Dec, 07:00" in WAT. */
export const formatDateTime = (d: Date) => dateTime.format(d);
