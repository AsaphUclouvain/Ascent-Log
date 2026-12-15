"use client";
import { useCallback, useEffect } from "react";
import { useLatestSolution } from "@/lib/queries";
import type { SessionDraft } from "@/hooks/useSessionDraft";
import { blankVersion, isBlank, loadVersion, settleVersion, untouched } from "@/lib/solutionVersions";

type Patch = (partial: Partial<SessionDraft> | ((d: SessionDraft) => Partial<SessionDraft>)) => void;

/**
 * A redo starts from the problem's latest saved solution: once the open problem's
 * latest version is known, empty editors take it (lib/solutionVersions.ts,
 * settleVersion). Also the two manual moves: load that version, or start blank.
 */
export function useStartingVersion(problemId: number | null | undefined, draft: SessionDraft, patch: Patch, ready: boolean) {
  const { data, isSuccess } = useLatestSolution(problemId);
  const latest = problemId && isSuccess ? data ?? null : undefined;

  useEffect(() => {
    if (!ready || !problemId) return;
    // Reads the newest draft, so typing that lands while the version loads is never overwritten.
    patch((d) => settleVersion(d, problemId, latest) ?? {});
  }, [ready, problemId, latest, patch]);

  // Text typed in this session that a load or a clear would throw away.
  const hasOwnText = !isBlank(draft) && !untouched(draft);

  const loadLatest = useCallback(() => {
    if (!problemId || !latest) return;
    if (hasOwnText && !window.confirm(`Replace the editors with your solution from attempt #${latest.number}? What you typed in this session is lost.`)) return;
    patch(loadVersion(problemId, latest));
  }, [problemId, latest, hasOwnText, patch]);

  const startBlank = useCallback(() => {
    if (!problemId) return;
    if (hasOwnText && !window.confirm("Clear the editors? Your edits in this session are lost; your saved versions stay.")) return;
    patch(blankVersion(problemId));
  }, [problemId, hasOwnText, patch]);

  return { latest: latest ?? null, loadLatest, startBlank };
}
