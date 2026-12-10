/** YYYY-MM-DD in the user's own time zone (toISOString() is UTC and can be a day off). */
export function localDateString(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fromIsoDay(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** "Dec 17" for a YYYY-MM-DD day. */
export function shortDate(iso: string): string {
  return fromIsoDay(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** "Thu, Dec 17" for a YYYY-MM-DD day. */
export function longDate(iso: string): string {
  return fromIsoDay(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

/** True while a YYYY-MM-DD day is still ahead of the user's today. */
export function isAfterToday(iso: string): boolean {
  return iso > localDateString();
}
