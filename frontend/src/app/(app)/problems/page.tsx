"use client";
import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import Link from "next/link";
import { Problem } from "@/lib/api";
import { useAttempts, useInfiniteProblems, useMastery, usePatterns, useProblem } from "@/lib/queries";
import { GroupSelect } from "@/components/groups/GroupSelect";
import TierBadge from "@/components/ui/TierBadge";
import MasteryMeter from "@/components/ui/MasteryMeter";
import EmptyIcon from "@/components/ui/EmptyIcon";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import { Bone, BoneText, Loading, boneWidth } from "@/components/ui/Skeleton";
import Markdown from "@/components/markdown/Markdown";
import CodeBlock from "@/components/markdown/CodeBlock";
import { CenteredSpinner } from "@/components/ui/Spinner";
import { sourceLink } from "@/lib/sources";
import { DIFF_COLOR } from "@/lib/difficulty";
import { ROUTES, sessionPath, problemReviewPath } from "@/lib/routes";


function mmss(s?: number | null) {
  const v = s || 0;
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;
}

function StatusIcon({ mastered, tried }: { mastered: boolean; tried: boolean }) {
  if (mastered) return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--success)" strokeWidth="2.2" aria-label="Mastered"><path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  if (tried) return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--warn)" strokeWidth="2" aria-label="Attempted"><circle cx="12" cy="12" r="7" /></svg>;
  return <span className="inline-block w-4" aria-hidden />;
}

/** The problem table's columns: header, rows and loading rows share them. */
const COLS = "grid-cols-[28px_1fr_auto] sm:grid-cols-[28px_1fr_160px_80px_56px_48px]";
const ROW = `grid ${COLS} gap-3 px-4 py-2.5 items-center text-[14px]`;
const stripe = (i: number) => (i % 2 ? "bg-surface-2" : "");

function ProblemRowBones() {
  return (
    <Loading label="Loading problems">
      {Array.from({ length: 14 }, (_, i) => (
        <div key={i} className={`${ROW} ${stripe(i)}`}>
          <Bone className="h-4 w-4 rounded-full" />
          <BoneText className="font-medium" w={boneWidth(i, 35, 40)} />
          <BoneText className="hidden sm:block text-[13px]" w={boneWidth(i + 1, 50, 40)} />
          <BoneText className="text-[13px] w-12" />
          <span className="hidden sm:block"><Bone className="h-[22px] w-7 rounded-md" /></span>
          <BoneText className="hidden sm:block text-[13px] w-4 justify-self-end" />
        </div>
      ))}
    </Loading>
  );
}

function AttemptBones() {
  return (
    <Loading label="Loading attempts">
      {[0, 1].map((i) => (
        <div key={i} className="flex gap-3 pb-5 last:pb-0">
          <Bone className="h-[22px] w-7 shrink-0 rounded-md" />
          <div className="flex-1 min-w-0 rounded-lg border border-line">
            <div className="px-3 py-2 border-b border-line"><BoneText className="text-[12px]" w="55%" /></div>
            <div className="p-3 space-y-1 text-[14px] leading-relaxed">
              <BoneText w="92%" /><BoneText w="80%" /><BoneText w={i ? "40%" : "65%"} />
            </div>
          </div>
        </div>
      ))}
    </Loading>
  );
}

export default function ProblemsPage() {
  const [diff, setDiff] = useState("All");
  const [group, setGroup] = useState("all");
  const [pattern, setPattern] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  // ?problem=<id> opens that problem's drawer (links from the logbook).
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get("problem"));
    if (id) setSelectedId(id);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!selectedId) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSelectedId(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  const { data: infiniteData, fetchNextPage, hasNextPage, isFetchingNextPage, status, error, refetch, isLoading } =
    useInfiniteProblems({ search, difficulty: diff, group, pattern });
  const allProblems = useMemo(() => infiniteData?.pages.flatMap((p) => p) ?? [], [infiniteData]);

  const observer = useRef<IntersectionObserver | null>(null);
  const sentinelRef = useCallback((node: HTMLDivElement | null) => {
    if (isFetchingNextPage) return;
    if (observer.current) observer.current.disconnect();
    observer.current = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) fetchNextPage();
    });
    if (node) observer.current.observe(node);
  }, [isFetchingNextPage, hasNextPage, fetchNextPage]);
  useEffect(() => () => observer.current?.disconnect(), []);

  // Per-user status for the table: mastery and best tier from all my attempts.
  const { data: masteryAll } = useMastery();
  const { data: attemptsAll } = useAttempts();
  const masteryById = useMemo(() => new Map((masteryAll ?? []).map((m) => [m.problem_id, m])), [masteryAll]);
  const triesById = useMemo(() => {
    const m = new Map<number, { tries: number; best: number }>();
    for (const a of attemptsAll ?? []) {
      const cur = m.get(a.problem_id);
      m.set(a.problem_id, { tries: (cur?.tries ?? 0) + 1, best: Math.min(cur?.best ?? 9, a.tier_reached) });
    }
    return m;
  }, [attemptsAll]);

  const fromList = allProblems.find((p) => p.id === selectedId) ?? null;
  const { data: fetched } = useProblem(selectedId, { enabled: !!selectedId && !fromList });
  const selected: Problem | null = fromList ?? fetched ?? null;

  if (status === "error" && error) return <ApiErrorBanner error={(error as any).message || String(error)} onRetry={() => refetch()} />;

  return (
    <>
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[24px] font-bold">Problems</h1>
        <div className="flex-1" />
        <Link href={ROUTES.addProblem} className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 py-1.5 text-[13px] font-medium hover:bg-paper">
          <span className="text-[15px] leading-none">+</span> Add problem
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-[360px]">
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search problems or patterns"
            aria-label="Search problems"
            className="w-full rounded-md border border-line-strong bg-surface pl-8 pr-3 py-1.5 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
        </div>
        <GroupSelect value={group} onChange={setGroup} />
        <PatternSelect group={group} value={pattern} onChange={setPattern} />
        <div className="inline-flex rounded-md border border-line-strong bg-surface p-0.5">
          {["All", "Easy", "Medium", "Hard"].map((d) => (
            <button key={d} onClick={() => setDiff(d)} className={`px-2.5 py-1 rounded text-[13px] ${diff === d ? "bg-ink text-on-ink" : "text-ink-muted hover:text-ink"}`}>{d}</button>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-line bg-surface overflow-hidden">
        <div className={`hidden sm:grid ${COLS} gap-3 px-4 h-9 items-center border-b border-line text-[12px] font-medium text-ink-muted`}>
          <span /><span>Title</span><span>Pattern</span><span>Difficulty</span><span>Best</span><span className="text-right">Tries</span>
        </div>
        {isLoading ? (
          <ProblemRowBones />
        ) : allProblems.length === 0 ? (
          <EmptyIcon kind="search" label="No matches" />
        ) : (
          <ul>
            {allProblems.map((p, i) => {
              const m = masteryById.get(p.id);
              const t = triesById.get(p.id);
              return (
                <li key={p.id}>
                  <button
                    onClick={() => setSelectedId(p.id)}
                    className={`w-full text-left ${ROW} hover:bg-paper ${stripe(i)} ${selectedId === p.id ? "!bg-accent-soft" : ""}`}
                  >
                    <StatusIcon mastered={!!m?.mastered} tried={!!t} />
                    <span className="truncate font-medium">{p.title}</span>
                    <span className="hidden sm:block truncate text-[13px] text-ink-muted" title={(p.patterns ?? []).join(", ")}>{(p.patterns ?? []).join(", ")}</span>
                    <span className={`text-[13px] ${DIFF_COLOR[p.difficulty ?? ""] || "text-ink-muted"}`}>{p.difficulty}</span>
                    <span className="hidden sm:block">{t ? <TierBadge tier={t.best} size="xs" /> : null}</span>
                    <span className="hidden sm:block text-right text-[13px] text-ink-muted">{t?.tries ?? ""}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div ref={sentinelRef} className="h-1" />
        {isFetchingNextPage && <CenteredSpinner className="p-3" label="Loading more problems" />}
      </div>
    </div>

    {/* Outside the space-y-4 stack: its top margin would push the fixed drawer 16px down. */}
    {selectedId && (
      <ProblemDrawer problem={selected} mastery={masteryById.get(selectedId)} onClose={() => setSelectedId(null)} problemId={selectedId} />
    )}
    </>
  );
}

/** Filter by one pattern ("" = every pattern), from the patterns in the chosen group. */
function PatternSelect({ group, value, onChange }: { group: string; value: string; onChange: (value: string) => void }) {
  const { data: patterns } = usePatterns(group);
  const options = patterns ?? [];
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Pattern"
      className="max-w-[200px] rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-[13px]"
    >
      <option value="">All patterns</option>
      {/* Keep the chosen pattern selectable when another group doesn't have it. */}
      {value && !options.includes(value) && <option value={value}>{value}</option>}
      {options.map((p) => <option key={p} value={p}>{p}</option>)}
    </select>
  );
}

function ProblemDrawer({ problem, problemId, mastery, onClose }: {
  problem: Problem | null;
  problemId: number;
  mastery?: { weight: number; threshold: number; mastered: boolean };
  onClose: () => void;
}) {
  const { data, isLoading, error, refetch } = useAttempts(problemId);
  const attempts = data ?? [];
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Problem history">
      <button className="absolute inset-0 bg-black/25" onClick={onClose} aria-label="Close" />
      <aside className="absolute right-0 top-0 h-full w-full sm:w-[600px] bg-surface border-l border-line shadow-xl flex flex-col animate-slide-in-right">
        <div className="flex items-start gap-3 px-5 py-4 border-b border-line">
          <div className="min-w-0 flex-1">
            {problem
              ? <h2 className="text-[18px] font-bold truncate">{problem.title}</h2>
              : <Loading label="Loading problem"><BoneText className="text-[18px] font-bold" w="60%" /><BoneText className="text-[13px] mt-0.5" w="45%" /></Loading>}
            {problem && (
              <div className="text-[13px] text-ink-muted mt-0.5 flex flex-wrap items-center gap-x-2">
                <span className={DIFF_COLOR[problem.difficulty ?? ""]}>{problem.difficulty}</span>
                {(problem.patterns ?? []).length > 0 && <span>· {(problem.patterns ?? []).join(", ")}</span>}
                {sourceLink(problem) && <a href={sourceLink(problem)!.url} target="_blank" rel="noreferrer" className="hover:text-accent">· {sourceLink(problem)!.name} ↗</a>}
              </div>
            )}
            {mastery && <div className="mt-2"><MasteryMeter weight={mastery.weight} threshold={mastery.threshold} mastered={mastery.mastered} showLabel /></div>}
          </div>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-md hover:bg-paper inline-flex items-center justify-center text-ink-muted">✕</button>
        </div>
        <div className="flex gap-2 px-5 py-3 border-b border-line">
          <Link href={problemReviewPath(problemId)} className="rounded-md border border-line-strong px-3 py-1.5 text-[13px] font-medium hover:bg-paper">Review</Link>
          <Link href={sessionPath({ problem: problemId })} className="rounded-md bg-accent text-white px-3 py-1.5 text-[13px] font-semibold hover:bg-accent-dark">Start session</Link>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {error ? <ApiErrorBanner error={(error as any).message} onRetry={() => refetch()} /> :
           isLoading ? <AttemptBones /> :
           attempts.length === 0 ? <EmptyIcon kind="attempts" label="No attempts yet" /> : (
            <ol className="relative">
              {attempts.map((a, idx) => (
                <li key={a.id} className="relative flex gap-3 pb-5 last:pb-0">
                  <div className="flex flex-col items-center">
                    <TierBadge tier={a.tier_reached} size="xs" />
                    {idx < attempts.length - 1 && <span className="w-px flex-1 bg-line mt-1" />}
                  </div>
                  <div className="flex-1 min-w-0 rounded-lg border border-line">
                    <div className="flex flex-wrap items-center gap-x-2 px-3 py-2 border-b border-line text-[12px] text-ink-muted">
                      <span className="text-ink font-medium">#{attempts.length - idx}</span>
                      <span>{a.attempted_at ? new Date(a.attempted_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : ""}</span>
                      <span>· solve {mmss(a.solve_seconds)}</span>
                      {a.confidence_before != null && <span>· confidence {a.confidence_before}/5</span>}
                      <span className="ml-auto capitalize">{a.outcome}</span>
                    </div>
                    <div className="p-3 space-y-2 text-[14px]">
                      {a.optimized_approach_notes && <Markdown value={a.optimized_approach_notes} className="leading-relaxed" />}
                      {a.brute_force_notes && (
                        <details className="text-[13px]">
                          <summary className="cursor-pointer text-ink-muted">Brute force</summary>
                          <Markdown value={a.brute_force_notes} className="mt-1 leading-relaxed" />
                        </details>
                      )}
                      {a.code_submission && (
                        <details className="text-[13px]">
                          <summary className="cursor-pointer text-ink-muted">Code</summary>
                          <CodeBlock code={a.code_submission} maxHeight="240px" className="mt-1" />
                        </details>
                      )}
                      {!a.optimized_approach_notes && !a.brute_force_notes && !a.code_submission && (
                        <EmptyIcon kind="notes" size={28} className="py-2" />
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </aside>
    </div>
  );
}
