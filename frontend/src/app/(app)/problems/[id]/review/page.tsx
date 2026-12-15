"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { useReview, useRedoQueue, useRedoLock } from "@/lib/queries";
import { daysUntil, longDate } from "@/lib/dates";
import { styleLeetCodeDescriptionHtml } from "@/lib/styleLeetCodeDescriptionHtml";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import TierBadge from "@/components/ui/TierBadge";
import LockedButton from "@/components/ui/LockedButton";
import EmptyIcon from "@/components/ui/EmptyIcon";
import Markdown from "@/components/markdown/Markdown";
import { Bone, BoneText, Loading } from "@/components/ui/Skeleton";
import CodeBlock from "@/components/markdown/CodeBlock";
import { sourceLink } from "@/lib/sources";
import type { Attempt } from "@/lib/api";
import { Link2 } from "lucide-react";
import { sessionPath, problemReviewPath, problemWalkthroughPath } from "@/lib/routes";
import { VersionChanges } from "@/components/review/VersionChanges";

function formatSeconds(s?: number | null) {
  if (s == null) return "—";
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}m ${sec}s`;
}

/** "Opens Thu, Dec 17 · in 4 days": why Retry timed is locked, shown on hover or tap. */
function retryHint(dueIso: string) {
  const n = daysUntil(dueIso);
  return `Opens ${longDate(dueIso)} · ${n === 1 ? "tomorrow" : `in ${n} days`}`;
}

/** Opens the attempt's walkthrough: its optimized explanation and code side by side, linked. */
function WalkthroughLink({ problemId, attempt }: { problemId: number; attempt: Attempt }) {
  const ready = !!attempt.optimized_approach_notes?.trim() && !!attempt.code_submission?.trim();
  const count = attempt.code_links?.length ?? 0;
  const label = <><Link2 size={13} aria-hidden /> Walkthrough{count > 0 ? ` · ${count}` : ""}</>;
  const cls = `inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[12px] font-medium`;
  if (!ready) {
    return (
      <span className={`${cls} cursor-not-allowed border-line text-ink-muted/60`} title="This attempt needs an optimized explanation and code">
        {label}
      </span>
    );
  }
  return (
    <Link
      href={problemWalkthroughPath(problemId, attempt.id)}
      data-testid="open-walkthrough"
      title={count ? "Review the explanation linked to the code" : "Link the optimized explanation to the code"}
      className={`${cls} border-line-strong bg-surface text-ink-muted hover:border-accent hover:text-accent`}
    >
      {label}
    </Link>
  );
}

function formatDate(d?: string | null) {
  if (!d) return "—";
  try { return new Date(d).toLocaleDateString(); } catch { return d; }
}

const SECTION = "rounded-lg border border-line bg-surface overflow-hidden";
const SECTION_HEAD = "px-4 h-10 flex items-center border-b border-line bg-surface-2 text-[13px] font-semibold";
const DESCRIPTION_BODY = "p-4 overflow-auto max-h-[72vh]";
const TAB_BAR = "flex flex-wrap items-center gap-x-1 gap-y-1 px-3 border-b border-line bg-surface-2";
const ATTEMPT_META = "flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-muted";
const LINE_WIDTHS = ["96%", "88%", "92%", "70%"];

function PaneTab({ label, active, onClick }: { label: string; active: boolean; onClick?: () => void }) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      disabled={!onClick}
      className={`relative px-2.5 py-2 text-[13px] ${active ? "text-ink font-semibold" : "text-ink-muted hover:text-ink"}`}
    >
      {label}
      {active && <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-accent" />}
    </button>
  );
}

/** Lines of 14px prose. */
function ProseBones({ lines, className = "" }: { lines: number; className?: string }) {
  return (
    <div className={`text-[14px] leading-relaxed ${className}`}>
      {Array.from({ length: lines }, (_, i) => (
        <BoneText key={i} w={i === lines - 1 ? "55%" : LINE_WIDTHS[i % LINE_WIDTHS.length]} />
      ))}
    </div>
  );
}

/** The review page while it loads: the real header, sections and tabs, bones for the problem and the attempt. */
function ReviewBones() {
  return (
    <Loading label="Loading the review" className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <BoneText className="text-[22px] font-bold leading-tight" w="45%" />
          <BoneText className="text-[13px] mt-0.5" w="30%" />
          <BoneText className="text-[13px] sm:hidden" w="40%" />
        </div>
        <Bone className="h-[30px] w-[92px] rounded-md" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <section className={SECTION}>
          <div className={SECTION_HEAD}>Description</div>
          <div className={DESCRIPTION_BODY}>
            <ProseBones lines={5} />
            <ProseBones lines={3} className="mt-4" />
            <Bone className="mt-4 h-[88px] w-full rounded-md" />
            <Bone className="mt-3 h-[88px] w-full rounded-md" />
            <ProseBones lines={3} className="mt-4" />
            <ProseBones lines={4} className="mt-4" />
          </div>
        </section>
        <section className={SECTION}>
          <div className={TAB_BAR}>
            <PaneTab label="Approach" active />
            <PaneTab label="Code" active={false} />
          </div>
          <div className="p-4">
            <div className={ATTEMPT_META}>
              <Bone className="h-[22px] w-7 rounded-md" />
              <BoneText className="w-[45%]" />
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <h3 className="text-[13px] font-semibold">Optimized</h3>
                <ProseBones lines={4} className="mt-1" />
              </div>
              <div>
                <h3 className="text-[13px] font-semibold">Brute force</h3>
                <ProseBones lines={3} className="mt-1" />
              </div>
            </div>
          </div>
        </section>
      </div>
    </Loading>
  );
}

export default function ReviewPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const problemId = Number(params.id);
  const initialAttemptId = searchParams.get("attempt_id") ? Number(searchParams.get("attempt_id")) : null;

  const [selectedAttemptId, setSelectedAttemptId] = useState<number | null>(initialAttemptId);
  const [paneState, setPaneState] = useState<"approach" | "code" | "changes">("approach");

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
  const versionIds = allIds.length > 0 ? allIds : attempt ? [attempt.id] : [];

  // Versions: every attempt keeps its own solution. "Changes" compares the open one
  // with the version it started from, else with the attempt before it.
  const numberOf = (id: number) => versionIds.length - versionIds.indexOf(id);
  const openIdx = attempt ? versionIds.indexOf(attempt.id) : -1;
  const startedFrom = attempt?.based_on_attempt_id != null && versionIds.includes(attempt.based_on_attempt_id)
    ? attempt.based_on_attempt_id
    : null;
  const compareId = startedFrom ?? (openIdx >= 0 ? versionIds[openIdx + 1] ?? null : null);

  const { data: comparedData } = useReview(
    paneState === "changes" && compareId != null ? problemId : null,
    compareId
  );
  const compared = comparedData?.attempt ?? null;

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
    router.push(problemReviewPath(nextInQueue.problem_id));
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

  if (isLoading) return <ReviewBones />;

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
  // An attempt without an earlier version has no Changes tab.
  const pane = paneState === "changes" && compareId == null ? "approach" : paneState;
  const setPane = setPaneState;
  const selectorIds = versionIds;

  const tabBtn = (t: "approach" | "code" | "changes", label: string) => (
    <PaneTab key={t} label={label} active={pane === t} onClick={() => setPane(t)} />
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
            <button onClick={goNext} title={`Next: ${nextInQueue.problem_title} (→ key)`} className="rounded-md border border-line-strong bg-surface px-3 py-1.5 text-[13px] font-medium hover:bg-paper">
              Next →
            </button>
          )}
          {retryOpensOn ? (
            <LockedButton
              label="Retry timed"
              hint={retryHint(retryOpensOn)}
              className="rounded-md bg-accent text-white px-3 py-1.5 text-[13px] font-semibold"
            />
          ) : (
            <Link href={sessionPath({ problem: problem.id })} title="New timed attempt; reschedules the redo" className="rounded-md bg-accent text-white px-3 py-1.5 text-[13px] font-semibold hover:bg-accent-dark">
              Retry timed
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <section className="rounded-lg border border-line bg-surface overflow-hidden">
          <div className={SECTION_HEAD}>Description</div>
          <div className={DESCRIPTION_BODY}>
            {problem.description_html ? (
              <div className="max-w-none" dangerouslySetInnerHTML={{ __html: styleLeetCodeDescriptionHtml(problem.description_html) }} />
            ) : (
              <EmptyIcon kind="notes" label="No statement" />
            )}
          </div>
        </section>

        <section className="rounded-lg border border-line bg-surface overflow-hidden">
          <div className={TAB_BAR} role="tablist">
            {tabBtn("approach", "Approach")}
            {tabBtn("code", "Code")}
            {compareId != null && tabBtn("changes", "Changes")}
            {/* One group, so on a narrow screen it wraps to its own row, still on the right. */}
            <div className="ml-auto flex items-center gap-2 py-1">
              {hasAttempt && <WalkthroughLink problemId={problem.id} attempt={attempt!} />}
              {selectorIds.length > 1 && (
                <select
                  value={selectedAttemptId ?? attempt?.id ?? selectorIds[0]}
                  onChange={(e) => setSelectedAttemptId(e.target.value ? Number(e.target.value) : null)}
                  aria-label="Solution version"
                  className="rounded-md border border-line-strong bg-surface px-2 py-1 text-[12px]"
                >
                  {selectorIds.map((id, idx) => (
                    <option key={id} value={id}>Version #{selectorIds.length - idx}{idx === 0 ? " (latest)" : ""}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {!hasAttempt ? (
            <EmptyIcon kind="attempts" label="No attempts yet" className="py-14">
              <Link href={sessionPath({ problem: problem.id })} className="mt-2 rounded-md bg-accent text-white px-3 py-1.5 text-[13px] font-semibold hover:bg-accent-dark">Start session</Link>
            </EmptyIcon>
          ) : (
            <div className="p-4">
              <div className={ATTEMPT_META}>
                <TierBadge tier={attempt!.tier_reached} size="xs" />
                <span>{formatDate(attempt!.attempted_at)}</span>
                <span>· intake {formatSeconds(attempt!.intake_seconds)}</span>
                <span>· solve {formatSeconds(attempt!.solve_seconds)}</span>
                {startedFrom != null && <span>· started from #{numberOf(startedFrom)}</span>}
                <span className="ml-auto capitalize">{attempt!.outcome}</span>
              </div>

              {pane === "changes" && compareId != null ? (
                compared ? (
                  <VersionChanges before={compared} after={attempt!} beforeNumber={numberOf(compareId)} />
                ) : (
                  <div className="mt-4 h-24 animate-pulse rounded-md bg-paper" aria-label="Loading changes" />
                )
              ) : pane === "approach" ? (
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
