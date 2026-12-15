/**
 * Day arithmetic for the activity dashboard (year heatmap and month calendar).
 * Days are YYYY-MM-DD strings in the user's own time zone; weeks start on Monday.
 */
import { addDays, fromIsoDay, localDateString, longDate } from "./dates";

/** "past-year" is the last 365 days ending today; a number is that calendar year. */
export type Period = "past-year" | number;

export type DayRange = { start: string; end: string };

export type DayCount = { attempts: number; solved: number };

/** The user's IANA time zone, sent so the server counts the same days the user sees. */
export function userTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export function periodRange(period: Period, today: string = localDateString()): DayRange {
  if (period === "past-year") return { start: addDays(today, -364), end: today };
  return { start: `${period}-01-01`, end: `${period}-12-31` };
}

export function monthRange(year: number, month0: number): DayRange {
  const last = new Date(year, month0 + 1, 0, 12).getDate();
  const mm = String(month0 + 1).padStart(2, "0");
  return { start: `${year}-${mm}-01`, end: `${year}-${mm}-${String(last).padStart(2, "0")}` };
}

/** Calendar years the user can pick, newest first: this year back to their first logged year. */
export function selectableYears(firstDay: string | null | undefined, today: string = localDateString()): number[] {
  const thisYear = Number(today.slice(0, 4));
  const first = firstDay ? Math.min(Number(firstDay.slice(0, 4)), thisYear) : thisYear;
  const years: number[] = [];
  for (let y = thisYear; y >= first; y--) years.push(y);
  return years;
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(iso: string): number {
  return (fromIsoDay(iso).getDay() + 6) % 7;
}

/**
 * Columns of 7 days (Monday first) covering start..end. Days outside the
 * range are null so the first and last weeks can be partial.
 */
export function heatmapWeeks({ start, end }: DayRange): (string | null)[][] {
  const weeks: (string | null)[][] = [];
  let cursor = addDays(start, -weekdayIndex(start));
  while (cursor <= end) {
    const week: (string | null)[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(cursor >= start && cursor <= end ? cursor : null);
      cursor = addDays(cursor, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

/** A month as rows of 7 cells (Monday first), padded with nulls. */
export function monthGrid(year: number, month0: number): (string | null)[] {
  const { start, end } = monthRange(year, month0);
  const cells: (string | null)[] = Array(weekdayIndex(start)).fill(null);
  for (let d = start; d <= end; d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7) cells.push(null);
  return cells;
}

/** Shade step for a day's attempts: 0 none, then 1, 2, 3–4, 5 or more. */
export function activityLevel(attempts: number): 0 | 1 | 2 | 3 | 4 {
  if (attempts <= 0) return 0;
  if (attempts === 1) return 1;
  if (attempts === 2) return 2;
  if (attempts <= 4) return 3;
  return 4;
}

/** Fill for each level: grey for none, then the orange accent from light to strong (globals.css --heat-*). */
export const LEVEL_FILL = ["var(--heat-0)", "var(--heat-1)", "var(--heat-2)", "var(--heat-3)", "var(--heat-4)"] as const;

export function plural(n: number, word: string): string {
  return `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;
}

/** "Wed, Dec 2 · 7 ascents, 5 solved": a day's tooltip on the heatmap and calendar. */
export function dayTitle(day: string, count?: DayCount): string {
  if (!count || count.attempts === 0) return `${longDate(day)} · no ascents`;
  return `${longDate(day)} · ${plural(count.attempts, "ascent")}, ${count.solved} solved`;
}
