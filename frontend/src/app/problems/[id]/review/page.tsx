"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { useReview, useRedoQueue, useRedoLock } from "@/lib/queries";
import { shortDate } from "@/lib/dates";
import { styleLeetCodeDescriptionHtml } from "@/lib/styleLeetCodeDescriptionHtml";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import TierBadge from "@/components/ui/TierBadge";
import EmptyIcon from "@/components/ui/EmptyIcon";
import Markdown from "@/components/markdown/Markdown";
import { SkeletonBox, SkeletonLine } from "@/components/ui/Skeleton";
import CodeBlock from "@/components/markdown/CodeBlock";
import { sourceLink } from "@/lib/sources";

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
  const [paneState, setPaneState] = useState<"approach" | "code">("approach");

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

  // Same rule as the session page's guard: before the redo is due, a retry can't be logged,
  // so "Retry timed" stays visible but disabled until the due date.
  const { data: lock } = useRedoLock(problem?.id);
  const retryOpensOn = lock?.locked && lock.problem_id === problem?.id && lock.due_date ? lock.due_date : null;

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
    return <EmptyIcon kind="search" label="Invalid problem" />;
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <SkeletonBox className="h-6 w-32 rounded-full" />
          <SkeletonBox className="h-4 w-48" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="rounded-lg border border-line bg-white p-5">
            <SkeletonLine w="50%" />
            <SkeletonBox className="h-[340px] mt-4" />
            <SkeletonLine w="90%" className="mt-3" />
          </div>
          <div className="rounded-lg border border-line bg-white p-5">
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
    return <EmptyIcon kind="search" label="Not found" />;
  }

  const hasAttempt = !!attempt;
  const pane = paneState;
  const setPane = setPaneState;
  const selectorIds = allIds.length > 0 ? allIds : (attempt ? [attempt.id] : []);

  const tabBtn = (t: "approach" | "code", label: string) => (
    <button
      key={t}
      role="tab"
      aria-selected={pane === t}
      onClick={() => setPane(t)}
      className={`relative px-2.5 py-2 text-[13px] ${pane === t ? "text-ink font-semibold" : "text-ink-muted hover:text-ink"}`}
    >
      {label}
      {pane === t && <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-accent" />}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] font-bold leading-tight truncate">{problem.title}</h1>
          <div className="text-[13px] text-ink-muted mt-0.5 flex flex-wrap items-center gap-x-2">
            <span>{problem.difficulty}</span>
            {(problem.patterns || []).length > 0 && <span>· {(problem.patterns || []).join(", ")}</span>}
            {sourceLink(problem) && <a href={sourceLink(problem)!.url} target="_blank" rel="noreferrer" className="hover:text-accent">· {sourceLink(problem)!.name} ↗</a>}
            {currentQueuePrimary && (
              <span className="inline-flex items-center gap-1.5">· <TierBadge tier={currentQueuePrimary.tier_at_creation ?? 0} size="xs" /> due {currentQueuePrimary.due_date}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {nextInQueue && (
            <button onClick={goNext} title={`Next: ${nextInQueue.problem_title} (→ key)`} className="rounded-md border border-line-strong bg-white px-3 py-1.5 text-[13px] font-medium hover:bg-paper">
              Next →
            </button>
          )}
          {retryOpensOn ? (
            <div className="flex flex-col items-end">
              <button
                disabled
                aria-describedby="retry-opens-on"
                title={`Not due yet. Wait until ${shortDate(retryOpensOn)} to retry.`}
                className="rounded-md bg-accent text-white px-3 py-1.5 text-[13px] font-semibold opacity-40 cursor-not-allowed"
              >
                Retry timed
              </button>
              <span id="retry-opens-on" className="mt-0.5 text-[11px] text-ink-muted">Opens {shortDate(retryOpensOn)}</span>
            </div>
          ) : (
            <Link href={`/session?problem=${problem.id}`} title="New timed attempt; reschedules the redo" className="rounded-md bg-accent text-white px-3 py-1.5 text-[13px] font-semibold hover:bg-accent-dark">
              Retry timed
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <section className="rounded-lg border border-line bg-white overflow-hidden">
          <div className="px-4 h-10 flex items-center border-b border-line bg-[#FBFBFC] text-[13px] font-semibold">Description</div>
          <div className="p-4 overflow-auto max-h-[72vh]">
            {problem.description_html ? (
              <div className="max-w-none" dangerouslySetInnerHTML={{ __html: styleLeetCodeDescriptionHtml(problem.description_html) }} />
            ) : (
              <EmptyIcon kind="notes" label="No statement" />
            )}
          </div>
        </section>

        <section className="rounded-lg border border-line bg-white overflow-hidden">
          <div className="flex items-center gap-1 px-3 border-b border-line bg-[#FBFBFC]" role="tablist">
            {tabBtn("approach", "Approach")}
            {tabBtn("code", "Code")}
            {selectorIds.length > 1 && (
              <select
                value={selectedAttemptId ?? attempt?.id ?? selectorIds[0]}
                onChange={(e) => setSelectedAttemptId(e.target.value ? Number(e.target.value) : null)}
                aria-label="Attempt"
                className="ml-auto rounded-md border border-line-strong bg-white px-2 py-1 text-[12px]"
              >
                {selectorIds.map((id, idx) => (
                  <option key={id} value={id}>Attempt #{selectorIds.length - idx}{idx === 0 ? " (latest)" : ""}</option>
                ))}
              </select>
            )}
          </div>

          {!hasAttempt ? (
            <EmptyIcon kind="attempts" label="No attempts yet" className="py-14">
              <Link href={`/session?problem=${problem.id}`} className="mt-2 rounded-md bg-accent text-white px-3 py-1.5 text-[13px] font-semibold hover:bg-accent-dark">Start session</Link>
            </EmptyIcon>
          ) : (
            <div className="p-4">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-muted">
                <TierBadge tier={attempt!.tier_reached} size="xs" />
                <span>{formatDate(attempt!.attempted_at)}</span>
                <span>· intake {formatSeconds(attempt!.intake_seconds)}</span>
                <span>· solve {formatSeconds(attempt!.solve_seconds)}</span>
                <span className="ml-auto capitalize">{attempt!.outcome}</span>
              </div>

              {pane === "approach" ? (
                <div className="mt-4 space-y-4 text-[14px]">
                  <div>
                    <h3 className="text-[13px] font-semibold">Optimized</h3>
                    {attempt!.optimized_approach_notes?.trim()
                      ? <Markdown value={attempt!.optimized_approach_notes} className="mt-1 leading-relaxed" />
                      : <EmptyIcon kind="notes" size={28} className="py-3" />}
                  </div>
                  <div>
                    <h3 className="text-[13px] font-semibold">Brute force</h3>
                    {attempt!.brute_force_notes?.trim()
                      ? <Markdown value={attempt!.brute_force_notes} className="mt-1 leading-relaxed" />
                      : <EmptyIcon kind="notes" size={28} className="py-3" />}
                  </div>
                </div>
              ) : attempt!.code_submission?.trim() ? (
                <CodeBlock code={attempt!.code_submission} className="mt-3" maxHeight="520px" />
              ) : (
                <EmptyIcon kind="code" label="No code" />
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
