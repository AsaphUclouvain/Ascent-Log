/**
 * Mastery weight, the same rules as the backend (backend/app/services/mastery.py).
 * Keep the two in step: the backend decides, this only previews.
 *
 *   new = old + r * (1 - old / 100) * gapBonus
 *
 * r: Unaided 60, Pattern only 45, One hint 30, Approach video 15, Full solution 10.
 * gapBonus: only for a good solve (T0-T2) after the redo was due: 1 + 0.03 per day late, at most 1.2.
 * Relapse: the same formula; a weak outcome adds only its small step (no reset, no drop).
 * Mastered: weight >= 80 AND the latest attempt is a good solve (Unaided, Pattern only, One hint).
 */
export const STEP_BY_TIER: Record<number, number> = { 0: 60, 1: 45, 2: 30, 3: 15, 4: 10 };
export const MASTERY_THRESHOLD = 80;
export const GAP_BONUS_PER_DAY = 0.03;
export const GAP_BONUS_MAX = 1.2;
/** "Wrong / TLE" tries in one attempt before it escalates to Tier 4 (WRONG_TRIES_CAP in mastery_config.py). */
export const WRONG_TRIES_CAP = 2;

export type Outcome = "solved" | "unresolved" | "gave_up" | string;

export function isGood(outcome: Outcome | null | undefined, tier: number | null | undefined): boolean {
  return outcome === "solved" && tier != null && tier <= 2;
}

export function stepFor(outcome: Outcome | null | undefined, tier: number | null | undefined): number {
  if (outcome !== "solved") return 0;
  return STEP_BY_TIER[tier ?? 4] ?? STEP_BY_TIER[4];
}

export function gapBonus(daysLate: number): number {
  if (daysLate <= 0) return 1;
  return Math.min(GAP_BONUS_MAX, 1 + GAP_BONUS_PER_DAY * daysLate);
}

export function nextWeight(
  old: number,
  outcome: Outcome | null | undefined,
  tier: number | null | undefined,
  daysLate = 0,
): number {
  const w = Math.max(0, Math.min(100, old));
  let r = stepFor(outcome, tier);
  if (isGood(outcome, tier)) r *= gapBonus(daysLate);
  return Math.min(100, w + r * (1 - w / 100));
}

export function isMastered(weight: number, latestOutcome: Outcome | null | undefined, latestTier: number | null | undefined): boolean {
  return weight >= MASTERY_THRESHOLD && isGood(latestOutcome, latestTier);
}

/** The scale a weight is shown on. The mastery line (MASTERY_THRESHOLD) is a mark on it, not its end. */
export const WEIGHT_SCALE = 100;

/** A weight held to 0–100, as the bar fills. */
export function clampWeight(weight: number): number {
  return Math.max(0, Math.min(WEIGHT_SCALE, weight));
}

/** "60 / 100", or "84 / 100 · mastered": the number stays when mastered. */
export function weightLabel(weight: number, mastered: boolean): string {
  const n = `${Math.round(clampWeight(weight))} / ${WEIGHT_SCALE}`;
  return mastered ? `${n} · mastered` : n;
}

/** "mastery 60 of 100", for sentences such as the done screen's headline. */
export function weightPhrase(weight: number): string {
  return `mastery ${Math.round(clampWeight(weight))} of ${WEIGHT_SCALE}`;
}

/** Whole days from a YYYY-MM-DD due date to a YYYY-MM-DD day (negative when before). */
export function daysBetween(dueIso: string, dayIso: string): number {
  const [y1, m1, d1] = dueIso.split("-").map(Number);
  const [y2, m2, d2] = dayIso.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/**
 * What logging this attempt would do: the weight after it, and whether it
 * completes mastery. `before` is the problem's current weight from the server.
 */
export function previewAttempt(opts: {
  before: number;
  wasMastered: boolean;
  outcome: Outcome | null | undefined;
  tier: number | null | undefined;
  dueDate?: string | null;
  today: string;
}): { weight: number; mastered: boolean; completesMastery: boolean } {
  const daysLate = opts.dueDate ? Math.max(0, daysBetween(opts.dueDate, opts.today)) : 0;
  const weight = nextWeight(opts.before, opts.outcome, opts.tier, daysLate);
  const mastered = isMastered(weight, opts.outcome, opts.tier);
  return { weight, mastered, completesMastery: mastered && !opts.wasMastered };
}
