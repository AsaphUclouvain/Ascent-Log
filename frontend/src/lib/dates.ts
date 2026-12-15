/** The user's IANA time zone, sent so the server counts the same days the user sees. */
export function userTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** YYYY-MM-DD in the user's own time zone (toISOString() is UTC and can be a day off). */
export function localDateString(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** A YYYY-MM-DD day as a local Date at noon (noon keeps day arithmetic clear of DST shifts). */
export function fromIsoDay(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

/** The YYYY-MM-DD day `n` days after (or before, if negative) `iso`. */
export function addDays(iso: string, n: number): string {
  const d = fromIsoDay(iso);
  d.setDate(d.getDate() + n);
  return localDateString(d);
}

/** The YYYY-MM-DD day of a stored timestamp, in the user's time zone. */
export function dayOf(timestamp: string): string {
  return localDateString(new Date(timestamp));
}

/** "Dec 17" for a YYYY-MM-DD day. */
export function shortDate(iso: string): string {
  return fromIsoDay(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** "Thu, Dec 17" for a YYYY-MM-DD day. */
export function longDate(iso: string): string {
  return fromIsoDay(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

/** Whole days from the user's today to a YYYY-MM-DD day (negative once it has passed). */
export function daysUntil(iso: string): number {
  return Math.round((fromIsoDay(iso).getTime() - fromIsoDay(localDateString()).getTime()) / 86_400_000);
}

/** True while a YYYY-MM-DD day is still ahead of the user's today. */
export function isAfterToday(iso: string): boolean {
  return iso > localDateString();
}
