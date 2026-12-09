"use client";
import { useMemo } from "react";
import type { RedoItem } from "@/lib/redo/types";
import { localDateString } from "@/lib/dates";

function todayIso() {
  return localDateString();
}

/**
 * The server already sorts `active` (due-active first, tier desc, due_date
 * asc, created_at); this just splits it into the buckets the UI shows,
 * plus the separately-fetched completed list. All local, all deterministic.
 */
export function useRedoBuckets(active: RedoItem[], allWithCompleted: RedoItem[]) {
  const today = todayIso();

  const snoozed = useMemo(
    () => active.filter((r) => r.status === "snoozed" || (r.snoozed_count ?? 0) > 0),
    [active]
  );
  const snoozedIds = useMemo(() => new Set(snoozed.map((s) => s.id)), [snoozed]);

  const ready = useMemo(
    () => active.filter((r) => !snoozedIds.has(r.id) && r.due_date <= today),
    [active, snoozedIds, today]
  );
  const upcoming = useMemo(
    () => active.filter((r) => !snoozedIds.has(r.id) && r.due_date > today),
    [active, snoozedIds, today]
  );
  const completed = useMemo(
    () => allWithCompleted.filter((r) => r.status === "completed" || !!r.completed_at),
    [allWithCompleted]
  );

  const counts = {
    ready: ready.length,
    upcoming: upcoming.length,
    snoozed: snoozed.length,
    completed: completed.length,
    totalActive: active.length,
  };

  return { ready, upcoming, snoozed, completed, counts };
}