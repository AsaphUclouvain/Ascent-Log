// The mastery map's numbers, worked out from what the backend sends
// (backend/app/services/mastery_map.py). Plain functions, so they can be tested.
import type { PatternStat } from "@/lib/api";

/** Mastered problems the last passed ring needed (passed rings stay passed). */
function lockedMastered(s: PatternStat) {
  const passed = s.ring_index ?? 0;
  return Math.max(0, ...(s.rings ?? []).filter((r) => r.index <= passed).map((r) => r.problems));
}

/**
 * The one progress number: mastered problems plus the partial credit of
 * problems not mastered yet (map_progress, decision 72), as a share of the
 * pattern's (capped) count, rounded down, never below the last passed ring.
 * Only a pattern on the outer ring shows 100.
 */
export function masteryPercent(s: PatternStat): number {
  if (s.at_ceiling) return 100;
  const count = s.map_count ?? 0;
  if (!count) return 0;
  const progress = Math.max(s.map_progress ?? s.mastered_count ?? 0, lockedMastered(s));
  return Math.max(0, Math.min(99, Math.floor((progress * 100) / count + 1e-9)));
}

/** What the hover shows: the average of best weights, untried problems as 0. */
export function averageWeight(s: PatternStat): number {
  return Math.round(Math.max(0, Math.min(100, s.avg_peak_weight ?? 0)));
}
