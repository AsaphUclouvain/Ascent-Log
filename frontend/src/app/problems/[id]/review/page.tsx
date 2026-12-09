"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { useReview, useRedoQueue } from "@/lib/queries";
import { styleLeetCodeDescriptionHtml } from "@/lib/styleLeetCodeDescriptionHtml";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import TierBadge from "@/components/ui/TierBadge";
import { SkeletonBox, SkeletonLine } from "@/components/ui/Skeleton";

function formatSeconds(s?: number | null) {
  if (s == null) return "—";
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}m ${sec}s`;
}

function formatDate(d?: string | null) {
  if (!d) return "—";
  try { return new Date(d).toLocaleDateString(); } catch { return d; }
}

export default function ReviewPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const problemId = Number(params.id);
  const initialAttemptId = searchParams.get("attempt_id") ? Number(searchParams.get("attempt_id")) : null;

  const [selectedAttemptId, setSelectedAttemptId] = useState<number | null>(initialAttemptId);

  // keep URL in sync when selector changes (shallow, no scroll)
  useEffect(() => {
    const urlVal = searchParams.get("attempt_id");
    const cur = selectedAttemptId ? String(selectedAttemptId) : "";
    if ((urlVal || "") === cur) return;
    const qs = new URLSearchParams(searchParams.toString());
    if (cur) qs.set("attempt_id", cur);
    else qs.delete("attempt_id");
    router.replace(`?${qs.toString()}`, { scroll: false } as any);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAttemptId]);

  // if initial URL had attempt_id, ensure state reflects it (handles back/forward)
  useEffect(() => {
    const urlId = searchParams.get("attempt_id") ? Number(searchParams.get("attempt_id")) : null;
    if (urlId !== selectedAttemptId) setSelectedAttemptId(urlId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const { data, isLoading, error, refetch } = useReview(Number.isNaN(problemId) ? null : problemId, selectedAttemptId);
  const { data: redoData } = useRedoQueue();

  const problem = data?.problem ?? null;
  const attempt = data?.attempt ?? null;
  const attemptCount = data?.attempt_count ?? 0;
  const allIds = data?.all_attempt_ids ?? [];

  // for selector: need attempts list for display? We only have ids, but we can show ids with dates via attempt metadata?
  // We'll show ids and tier/date if we have attempt; for other ids we only show id. Better to show dropdown with ids.
  // If we need more detail, we could fetch attempts separately, but spec says selector can be populated without second call via all_attempt_ids.
  // We'll show "Attempt #id — most recent" etc.

  // Queue is deduplicated by problem (single active per problem, spaced sequence kept in DB).
  // Review does not need to work around duplicate active items.
  const nextInQueue = useMemo(() => {
    if (!redoData || !problem) return null;
    const idx = redoData.findIndex((r) => r.problem_id === problem.id);
    if (idx === -1) return null;
    const next = redoData[idx + 1];
    if (!next || !next.problem_id || next.problem_id === problem.id) return null;
    return next;
  }, [redoData, problem]);

  // Current problem's queue state — coherent feature, not patched list
  const currentQueueItems = useMemo(() => {
    if (!redoData || !problem) return [];
    return redoData.filter(r => r.problem_id === problem.id);
  }, [redoData, problem]);
  const currentQueuePrimary = currentQueueItems[0] ?? null;

  const goNext = () => {
    if (!nextInQueue?.problem_id) return;
    router.push(`/problems/${nextInQueue.problem_id}/review`);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" && nextInQueue) {
        // avoid when typing in inputs
        const tag = (document.activeElement?.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select") return;
        goNext();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // goNext only reads nextInQueue, so this dependency list is complete.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextInQueue]);

  if (Number.isNaN(problemId)) {
    return <div className="mono text-sm text-ink-muted py-12 text-center">Invalid problem id.</div>;
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <SkeletonBox className="h-6 w-32 rounded-full" />
          <SkeletonBox className="h-4 w-48" />
        </div>
        <div className="grid lg:grid-cols-2 gap-6 items-start">
          <div className="rounded-[14px] border border-line bg-white p-5">
            <SkeletonLine w="50%" />
            <SkeletonBox className="h-[340px] mt-4" />
            <SkeletonLine w="90%" className="mt-3" />
          </div>
          <div className="rounded-[14px] border border-line bg-white p-5">
            <SkeletonLine w="40%" />
            <SkeletonBox className="h-[220px] mt-3" />
            <SkeletonLine w="70%" className="mt-4" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4 max-w-[900px]">
        <ApiErrorBanner error={(error as any).message || String(error)} onRetry={() => refetch()} />
      </div>
    );
  }

  if (!problem) {
    return <div className="mono text-sm text-ink-muted py-12 text-center">Problem not found.</div>;
  }

  const hasAttempt = !!attempt;
  const selectorIds = allIds.length > 0 ? allIds : (attempt ? [attempt.id] : []);

  return (
    <div className="space-y-6">
      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-3 animate-fade-in-up">
        <div>
          <div className="mono text-[11px] tracking-[0.18em] uppercase text-ink-muted">Review — read-only refresh</div>
          <h1 className="text-[24px] font-serif font-semibold leading-none mt-1">{problem.title}</h1>
          <div className="mono text-xs text-ink-muted mt-1">
            {problem.difficulty} • {(problem.patterns || []).join(", ") || "—"} •{" "}
            <a href={problem.leetcode_url || "#"} target="_blank" className="underline decoration-dotted hover:text-ink">
              {(problem.leetcode_url || "").replace("https://leetcode.com/problems/", "") || "link"}
            </a>
            {attemptCount > 0 && <span> • {attemptCount} attempt{attemptCount !== 1 ? "s" : ""}</span>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/problems" className="rounded-full border border-line bg-white px-4 py-1.5 text-xs mono hover:bg-paper transition">
            ← Back
          </Link>
          <Link href={`/session?problem=${problem.id}`} className="rounded-full bg-ink text-white px-4 py-1.5 text-xs font-medium hover:bg-black transition hover-lift">
            Retry instead →
          </Link>
          {nextInQueue && (
            <button onClick={goNext} className="rounded-full border border-line bg-[#FDFBF7] px-4 py-1.5 text-xs mono hover:bg-white transition hover-lift hidden sm:inline-flex items-center gap-1">
              Next in queue <span aria-hidden>→</span>
            </button>
          )}
        </div>
      </div>

      {currentQueuePrimary && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-[#FDFBF7] px-3 py-2 animate-fade-in mono text-[11px] text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-400/70 animate-pulse" aria-hidden />
            In queue
          </span>
          <span>·</span>
          <span>due {currentQueuePrimary.due_date}</span>
          <span>·</span>
          <TierBadge tier={currentQueuePrimary.tier_at_creation ?? 0} size="xs" />
          <span>·</span>
          <span className="capitalize">{currentQueuePrimary.status ?? "active"}</span>
          {currentQueuePrimary.snoozed_count ? <span>· snoozed {currentQueuePrimary.snoozed_count}×</span> : null}
          <span className="ml-auto hidden sm:inline">Tier-capped: {currentQueuePrimary.tier_at_creation === 0 || currentQueuePrimary.tier_at_creation === 1 ? "7d" : currentQueuePrimary.tier_at_creation === 2 ? "5d" : "3d"} cap · <Link href="/redo" className="underline decoration-dotted hover:text-ink">View queue</Link></span>
        </div>
      )}

      {nextInQueue && (
        <div className="flex items-center justify-between rounded-xl border border-line-strong bg-[#F7F3EA] px-3 py-2 animate-fade-in sm:hidden">
          <span className="mono text-[11px] text-ink-muted">Next: {nextInQueue.problem_title}</span>
          <button onClick={goNext} className="rounded-full bg-ink text-white px-3 py-1 text-xs">Next →</button>
        </div>
      )}

      {/* two-pane */}
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        {/* left: description */}
        <div className="rounded-[14px] border border-line bg-white p-5 animate-fade-in-up stagger-1 hover-lift min-h-[320px] flex flex-col">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Problem statement</h2>
            <span className="mono text-[11px] text-ink-muted border border-line rounded-full px-2 py-0.5 bg-paper">reference</span>
          </div>
          <div className="mt-3 flex-1 overflow-auto max-h-[70vh] lg:max-h-[72vh] rounded-xl border border-line bg-[#FDFBF7] p-4">
            {problem.description_html ? (
              <div
                className="max-w-none"
                dangerouslySetInnerHTML={{ __html: styleLeetCodeDescriptionHtml(problem.description_html) }}
              />
            ) : (
              <div className="mono text-sm text-ink-muted py-8 text-center">
                No cached statement yet.<br />
                <span className="text-xs">Run <code className="bg-white border border-line rounded px-1">fetch_problem_data.py</code> to populate.</span>
              </div>
            )}
          </div>
          <div className="mono text-[11px] text-ink-muted mt-2">Scrollable, read-only. No timer, no autosave.</div>
        </div>

        {/* right: your solution */}
        <div className="rounded-[14px] border border-line bg-white p-5 animate-fade-in-up stagger-2 hover-lift min-h-[320px] flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold">Your solution</h2>
            {selectorIds.length > 1 && (
              <label className="flex items-center gap-2 mono text-xs">
                <span className="text-ink-muted">Attempt</span>
                <select
                  value={selectedAttemptId ?? attempt?.id ?? selectorIds[0]}
                  onChange={(e) => setSelectedAttemptId(e.target.value ? Number(e.target.value) : null)}
                  className="rounded-full border border-line bg-paper px-3 py-1.5 text-xs outline-none focus:border-ink focus:bg-white"
                >
                  {selectorIds.map((id, idx) => (
                    <option key={id} value={id}>
                      #{selectorIds.length - idx} — id {id} {idx === 0 ? "(most recent)" : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {!hasAttempt ? (
            <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-paper py-12 text-center mt-3">
              <div className="mono text-sm text-ink-muted">No attempt logged for this problem yet.</div>
              <div className="mono text-xs text-ink-muted mt-1">Review needs a prior Session. Start a timed attempt first.</div>
              <Link href={`/session?problem=${problem.id}`} className="mt-3 rounded-full bg-ink text-white px-4 py-1.5 text-xs font-medium hover:bg-black">
                Start Session →
              </Link>
            </div>
          ) : (
            <>
              {/* metadata strip */}
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 mono text-[11px]">
                <TierBadge tier={attempt!.tier_reached} size="xs" />
                <span className="text-ink-muted">• {formatDate(attempt!.attempted_at)}</span>
                <span className="text-ink-muted">• intake {formatSeconds(attempt!.intake_seconds)}</span>
                <span className="text-ink-muted">• solve {formatSeconds(attempt!.solve_seconds)}</span>
                <span className="ml-auto hidden sm:inline text-ink-muted">{attempt!.outcome}</span>
              </div>

              {/* collapsible reasoning — collapsed by default */}
              <div className="mt-3 space-y-2">
                <details className="group rounded-xl border border-line bg-paper open:bg-white transition">
                  <summary className="flex items-center justify-between px-3 py-2.5 cursor-pointer list-none">
                    <span className="mono text-[11px] tracking-widest uppercase text-ink-muted">Brute-force notes</span>
                    <span className="mono text-xs text-ink-muted group-open:rotate-180 transition-transform">▾</span>
                  </summary>
                  <div className="px-3 pb-3 text-sm leading-relaxed whitespace-pre-wrap border-t border-line pt-2">
                    {attempt!.brute_force_notes?.trim() ? attempt!.brute_force_notes : <span className="text-ink-muted italic">— not captured</span>}
                  </div>
                </details>
                <details className="group rounded-xl border border-line bg-paper open:bg-white transition">
                  <summary className="flex items-center justify-between px-3 py-2.5 cursor-pointer list-none">
                    <span className="mono text-[11px] tracking-widest uppercase text-ink-muted">Optimized approach notes</span>
                    <span className="mono text-xs text-ink-muted group-open:rotate-180 transition-transform">▾</span>
                  </summary>
                  <div className="px-3 pb-3 text-sm leading-relaxed whitespace-pre-wrap border-t border-line pt-2">
                    {attempt!.optimized_approach_notes?.trim() ? attempt!.optimized_approach_notes : <span className="text-ink-muted italic">— not captured</span>}
                  </div>
                </details>
              </div>

              {/* code — primary */}
              <div className="mt-3 flex-1">
                <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Code submission</div>
                {attempt!.code_submission?.trim() ? (
                  <pre className="mt-1.5 mono text-xs bg-ink text-white p-3 rounded-xl overflow-auto max-h-[420px] border border-ink whitespace-pre-wrap break-words">
                    {attempt!.code_submission}
                  </pre>
                ) : (
                  <div className="mt-1.5 mono text-xs text-ink-muted border border-dashed border-line rounded-xl p-4 text-center bg-paper">No code captured for this attempt.</div>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <Link href={`/session?problem=${problem.id}`} className="rounded-full border border-line bg-white px-4 py-1.5 text-xs mono hover:bg-paper transition">
                  Retry instead — new timed attempt
                </Link>
                {nextInQueue && (
                  <button onClick={goNext} className="rounded-full bg-ink text-white px-4 py-1.5 text-xs font-medium hover:bg-black transition ml-auto hidden lg:inline-flex">
                    Next in queue → <span className="opacity-60 ml-1">({nextInQueue.problem_title})</span>
                  </button>
                )}
              </div>
              <div className="mono text-[11px] text-ink-muted mt-2">Review is read-only — editing goes through Session so timing stays clean. Press <span className="bg-white border border-line rounded px-1">→</span> for next.</div>
            </>
          )}
        </div>
      </div>

      {/* cram hint */}
      <div className="rounded-xl border border-line-strong bg-[#F7F3EA] p-3 mono text-xs leading-relaxed text-ink-muted animate-fade-in">
        <b className="text-ink">Review vs. Retry:</b> Review is a 1–2 min glance (no timer, no new row). Retry logs a new <code className="bg-white border border-line rounded px-1">attempt</code> and reschedules redo. Use Review for rapid pre-interview refresh.
      </div>
    </div>
  );
}
