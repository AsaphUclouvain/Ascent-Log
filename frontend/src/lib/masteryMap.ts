// The mastery map's numbers, worked out from what the backend sends
// (backend/app/services/mastery_map.py). Plain functions, so they can be tested.
import type { PatternStat } from "@/lib/api";

/**
 * The one progress number: the backend's map_progress (mastered problems plus
 * the partial credit of problems not mastered yet, never below the last passed
 * ring; decision 72) as a share of the pattern's (capped) count, rounded down.
 * Only a pattern on the outer ring shows 100.
 */
export function masteryPercent(s: PatternStat): number {
  if (s.at_ceiling) return 100;
  const count = s.map_count ?? 0;
  if (!count) return 0;
  // The 1e-9 keeps float error from rounding a whole percent down (0.29 * 100 = 28.999…).
  return Math.max(0, Math.min(99, Math.floor(((s.map_progress ?? 0) * 100) / count + 1e-9)));
}

/** What the hover shows: the average of best weights, untried problems as 0. */
export function averageWeight(s: PatternStat): number {
  return Math.round(Math.max(0, Math.min(100, s.avg_peak_weight ?? 0)));
}
