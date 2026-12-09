"use client";
import { useEffect } from "react";
import type { SessionPhase } from "./useSessionDraft";

/** Advances intakeSec/solveSec once per second while the matching phase is active. */
export function useSessionTimer(phase: SessionPhase, onTick: (field: "intakeSec" | "solveSec") => void) {
  useEffect(() => {
    if (phase === "idle") return;
    const id = setInterval(() => onTick(phase === "intake" ? "intakeSec" : "solveSec"), 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
}
