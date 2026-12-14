"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReadonlyURLSearchParams } from "next/navigation";
import { api, type Problem } from "@/lib/api";
import { slugFromUrlSafe } from "@/lib/sessionKeys";

function readProblemParam(searchParams: ReadonlyURLSearchParams) {
  return (
    searchParams.get("problem") ||
    searchParams.get("problem_id") ||
    searchParams.get("slug") ||
    searchParams.get("id") ||
    ""
  ).trim();
}

function findInList(problems: Problem[], qp: string): Problem | null {
  const pid = Number(qp);
  if (qp !== "" && !Number.isNaN(pid)) {
    return problems.find((p) => p.id === pid) || null;
  }
  const slug = qp.toLowerCase();
  return (
    problems.find((p) => slugFromUrlSafe((p.leetcode_url || "").toLowerCase()) === slug) ||
    problems.find((p) => p.title.toLowerCase() === slug) ||
    null
  );
}

interface Args {
  problems: Problem[];
  draftHydrated: boolean;
  draftSelectedId: number | null;
  onSelectedChange: (id: number | null) => void;
  searchParams: ReadonlyURLSearchParams;
  router: { replace: (href: string, opts?: any) => void };
  /** Called with the outgoing problem id right before the selection changes, so scroll can be saved. */
  onBeforeSwitch?: (previousId: number | null) => void;
  /** While true (e.g. showing the post-submit confirmation), URL <-> selection syncing pauses. */
  suspended?: boolean;
}

/**
 * Single owner of "which problem is selected", reconciling three sources
 * that used to fight each other via three separate effects in the page:
 * the shareable `?problem=` URL param, the localStorage draft, and direct
 * user clicks. URL wins on first load (shareable links); the draft fills
 * in otherwise; clicks always win going forward.
 */
export function useProblemSelection({
  problems,
  draftHydrated,
  draftSelectedId,
  onSelectedChange,
  searchParams,
  router,
  onBeforeSwitch,
  suspended = false,
}: Args) {
  const [selected, setSelectedState] = useState<Problem | null>(null);
  const [resolved, setResolved] = useState(false);
  // A problem asked for by the URL or the draft that is still being fetched.
  const [fetching, setFetching] = useState(false);
  const ignoreNextUrlSync = useRef(false);

  const setUrlParam = useCallback(
    (id: number | null) => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("problem_id");
      params.delete("slug");
      params.delete("id");
      if (id) params.set("problem", String(id));
      else params.delete("problem");
      ignoreNextUrlSync.current = true;
      const qs = params.toString();
      router.replace(qs ? `/session?${qs}` : "/session", { scroll: false });
      setTimeout(() => {
        ignoreNextUrlSync.current = false;
      }, 50);
    },
    [router, searchParams]
  );

  const setSelected = useCallback(
    (p: Problem | null) => {
      onBeforeSwitch?.(selected?.id ?? null);
      setSelectedState(p);
      onSelectedChange(p?.id ?? null);
    },
    [onBeforeSwitch, onSelectedChange, selected?.id]
  );

  // ---- One-time resolution: URL wins, draft is the fallback. ----
  useEffect(() => {
    if (resolved || draftHydrated === false) return;
    const qp = readProblemParam(searchParams);
    // Wait for the list unless there is an id/slug we can fetch directly.
    if (problems.length === 0 && !qp && !draftSelectedId) return;

    if (qp) {
      const fromUrl = findInList(problems, qp);
      if (fromUrl) {
        setSelectedState(fromUrl);
        onSelectedChange(fromUrl.id);
        setResolved(true);
        return;
      }
      const pid = Number(qp);
      if (!Number.isNaN(pid)) {
        setFetching(true);
        api.getProblem(pid).then((p) => {
          if (!p) return;
          setSelectedState(p);
          onSelectedChange(p.id);
        }).catch(() => {}).finally(() => setFetching(false));
      } else {
        // A slug that is not on the first page of the list: ask the API.
        setFetching(true);
        api.listProblems({ search: qp, limit: "20" }).then((list: Problem[]) => {
          const p = findInList(list ?? [], qp);
          if (p) {
            setSelectedState(p);
            onSelectedChange(p.id);
          }
        }).catch(() => {}).finally(() => setFetching(false));
      }
      setResolved(true);
      return;
    }

    if (draftSelectedId) {
      const fromDraft = problems.find((p) => p.id === draftSelectedId);
      if (fromDraft) setSelectedState(fromDraft);
      else {
        setFetching(true);
        api.getProblem(draftSelectedId).then((p) => p && setSelectedState(p)).catch(() => {}).finally(() => setFetching(false));
      }
    }
    setResolved(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolved, draftHydrated, draftSelectedId, problems, searchParams]);

  // ---- selected -> URL (shareable links) ----
  useEffect(() => {
    if (!resolved || suspended) return;
    const current = readProblemParam(searchParams);
    const next = selected ? String(selected.id) : "";
    if (current === next) return;
    setUrlParam(selected?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, resolved, suspended]);

  // ---- URL -> selected (back/forward, manual edits) ----
  useEffect(() => {
    if (!resolved || suspended || problems.length === 0 || ignoreNextUrlSync.current) return;
    const qp = readProblemParam(searchParams);
    const selectedId = selected?.id ? String(selected.id) : "";
    if (qp === selectedId) return;
    if (!qp) {
      if (selected !== null) setSelected(null);
      return;
    }
    const found = findInList(problems, qp);
    if (found && found.id !== selected?.id) setSelectedState(found);
    else if (!found && !Number.isNaN(Number(qp))) {
      api.getProblem(Number(qp)).then((p) => p && setSelectedState(p)).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, resolved, problems]);

  const selectProblem = useCallback((p: Problem) => setSelected(p), [setSelected]);
  const clearSelection = useCallback(() => setSelected(null), [setSelected]);

  // True while the problem the URL or draft names is on its way, so the
  // session can show the statement's skeleton instead of the picker.
  const selecting = fetching || (!resolved && Boolean(readProblemParam(searchParams) || draftSelectedId));

  return { selected, hydrated: resolved, selecting, selectProblem, clearSelection };
}
