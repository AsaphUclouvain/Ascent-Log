/**
 * Showing the server's session clock (decision 87). The server stamps each start, move
 * and pause and counts the time; logging an attempt takes the time from it. The browser
 * only shows it: the seconds the server sent, plus the time since they arrived while a
 * phase runs. So time keeps counting on LeetCode, in another tab, on another page or
 * after a reload, and changing what the page shows changes nothing that is logged.
 */
export type SessionPhase = "idle" | "intake" | "solve";

/** GET/PUT /session-timer: the clock at the moment of the response. */
export interface SessionTimerSnapshot {
  problem_id: number;
  phase: SessionPhase;
  intake_seconds: number;
  solve_seconds: number;
}

export interface ShownClock {
  phase: SessionPhase;
  intakeSec: number;
  solveSec: number;
}

export const STOPPED: ShownClock = { phase: "idle", intakeSec: 0, solveSec: 0 };

/**
 * What to show at `now` for `problemId`, from a snapshot received at `receivedAt` (both
 * epoch ms on this device, so the server's and device's clocks never have to agree).
 * A clock for another problem, or none, shows 0:00 paused.
 */
export function shownClock(
  snap: SessionTimerSnapshot | null | undefined,
  problemId: number | null | undefined,
  receivedAt: number,
  now: number
): ShownClock {
  if (!snap || problemId == null || snap.problem_id !== problemId) return STOPPED;
  let intake = snap.intake_seconds;
  let solve = snap.solve_seconds;
  const since = Math.max(0, now - receivedAt) / 1000;
  if (snap.phase === "intake") intake += since;
  else if (snap.phase === "solve") solve += since;
  return { phase: snap.phase, intakeSec: Math.floor(intake), solveSec: Math.floor(solve) };
}
