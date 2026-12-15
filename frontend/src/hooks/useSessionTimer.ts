"use client";
import { useEffect, useState } from "react";
import { useResetSessionTimer, useSessionPhase, useSessionTimerQuery } from "@/lib/queries";
import { shownClock, type SessionPhase } from "@/lib/sessionClock";

/**
 * The session clock for the open problem, kept by the server (lib/sessionClock.ts).
 * Start, move and pause are requests; the server stamps the moment. The interval only
 * redraws; when a background tab throttles it, nothing is lost, and coming back to the
 * tab asks the server again.
 */
export function useSessionTimer(problemId: number | null | undefined) {
  const query = useSessionTimerQuery();
  const setPhase = useSessionPhase();
  const reset = useResetSessionTimer();
  const [now, setNow] = useState(() => Date.now());

  const clock = shownClock(query.data, problemId, query.dataUpdatedAt, Math.max(now, query.dataUpdatedAt));
  const running = clock.phase !== "idle";

  useEffect(() => {
    setNow(Date.now());
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running, query.dataUpdatedAt]);

  const error = setPhase.error ?? reset.error ?? query.error;
  return {
    ...clock,
    /** Start, move on or pause the open problem's clock. */
    toPhase: (phase: SessionPhase) => problemId != null && setPhase.mutate({ problem_id: problemId, phase }),
    reset: () => reset.mutate(),
    busy: setPhase.isPending || reset.isPending,
    error: error ? (error as Error).message : null,
  };
}
