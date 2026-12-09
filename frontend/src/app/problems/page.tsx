"use client";
import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import { Problem } from "@/lib/api";
import { useAttempts, useInfiniteProblems, useMastery } from "@/lib/queries";
import TierBadge from "@/components/ui/TierBadge";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import { SkeletonBox, SkeletonList } from "@/components/ui/Skeleton";
import MarkdownPreview from "@/components/problems/MarkdownPreview";

export default function ProblemsPage() {
  const [diff, setDiff] = useState("All");
  const [selected, setSelected] = useState<Problem | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  // Debounce onChange so each keystroke gets its own query without flooding the API.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Infinite scroll query
  const {
    data: infiniteData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    status,
    error,
    refetch,
    isLoading,
  } = useInfiniteProblems({ search, difficulty: diff });

  // Flatten all loaded pages into a single array
  const allProblems = useMemo(
    () => infiniteData?.pages.flatMap(page => page) ?? [],
    [infiniteData]
  );

  // Infinite scroll sentinel via IntersectionObserver
  const sentinelRef = useCallback((node: HTMLDivElement | null) => {
    if (isFetchingNextPage) return;
    if (observer.current) observer.current.disconnect();
    observer.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
        fetchNextPage();
      }
    });
    if (node) observer.current.observe(node);
  }, [isFetchingNextPage, hasNextPage, fetchNextPage]);

  const observer = useRef<IntersectionObserver | null>(null);
  useEffect(() => {
    return () => { if (observer.current) observer.current.disconnect(); };
  }, []);

  // Attempts for selected problem
  const { data: masteryData } = useMastery(selected?.id);
  const selectedMastery = selected ? (masteryData ?? []).find((m) => m.problem_id === selected.id) : undefined;
  const { data: attemptsData, isLoading: loadingAttempts, error: attemptsErr, isFetching: attemptsFetching, refetch: refetchAttempts } = useAttempts(selected?.id);
  const attempts = attemptsData ?? [];
  const attemptsError = (attemptsErr as any)?.message ?? null;

  const open = (p: Problem) => setSelected(p);

  // Error state
  if (status === "error" && error) {
    return (
      <div className="space-y-4">
        <ApiErrorBanner error={(error as any).message || String(error)} onRetry={() => refetch()} />
      </div>
    );
  }

  // Loading state (initial load of first page)
  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <div className="h-3 w-32 bg-line/60 rounded-full animate-pulse" />
          <div className="h-7 w-64 bg-paper rounded mt-3 animate-pulse" />
        </div>
        <div className="grid lg:grid-cols-[380px_1fr] gap-6 items-start">
          <div className="rounded-[14px] border border-line bg-white p-4">
            <SkeletonBox className="h-10" />
            <div className="mt-3 flex gap-1.5">
              {[...Array(4)].map((_, i) => <SkeletonBox key={i} className="h-6 w-16 rounded-full" />)}
            </div>
            <SkeletonList rows={6} />
          </div>
          <SkeletonBox className="h-[300px]" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="animate-fade-in-up">
        <div className="mono text-[11px] tracking-[0.18em] uppercase text-ink-muted">Problem library — {allProblems.length} loaded{search ? ` for “${search}”` : ""}</div>
        <h1 className="text-[26px] font-serif font-semibold leading-none mt-1">Problems &amp; Approach Evolution</h1>
        <p className="text-sm text-ink-muted mt-2">Search by title or slug prefix. Results load continuously as you scroll.</p>
      </div>

      <div className="grid lg:grid-cols-[380px_1fr] gap-6 items-start">
        <div className="rounded-[14px] border border-line bg-white p-4 sticky top-[70px] max-h-[calc(100vh-90px)] overflow-auto animate-fade-in-up stagger-1 hover-lift">
          <div className="flex gap-2">
            <input
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              placeholder="Search title or slug prefix…"
              className="flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:bg-white focus:border-ink"
            />
            <span className="sr-only" aria-live="polite">{isFetchingNextPage ? "Loading more problems" : ""}</span>
          </div>
          <div className="mt-3 flex gap-1.5">
            {["All","Easy","Medium","Hard"].map(d => (
              <button key={d} onClick={() => setDiff(d)} className={`rounded-full px-3 py-1 text-xs mono border transition hover-lift ${diff === d ? "bg-ink text-white border-ink" : "bg-paper border-line hover:bg-white"}`}>{d}</button>
            ))}
          </div>
          <div className="mono text-[11px] text-ink-muted mt-3">{allProblems.length} problems loaded{search ? " matching prefix" : ""}</div>
          <div className="mt-2 space-y-1.5">
            {allProblems.map((p, idx) => (
              <button key={p.id} onClick={() => open(p)} className={`w-full text-left rounded-xl border p-3 transition hover-lift animate-fade-in ${selected?.id === p.id ? "bg-ink text-white border-ink" : "bg-paper border-line hover:bg-white"}`} style={{ animationDelay: `${Math.min(idx * 18, 240)}ms` }}>
                <div className={`text-sm font-medium leading-tight ${selected?.id === p.id ? "text-white" : "text-ink"}`}>
                  {p.title}
                  {(p.attempts_count ?? 0) > 0 && <span className="ml-1.5 text-[10px] bg-white/20 px-1.5 py-0.5 rounded-full">✓ {p.attempts_count}</span>}
                </div>
                <div className={`mono text-[11px] mt-1 ${selected?.id === p.id ? "text-white/70" : "text-ink-muted"}`}>{p.difficulty} • {(p.patterns ?? []).join(", ") || "—"}</div>
              </button>
            ))}
          </div>
          {/* Infinite scroll sentinel */}
          <div ref={sentinelRef} className="h-4 mt-3" />
          {isFetchingNextPage && (
            <div className="space-y-2 mt-2">
              {[...Array(3)].map((_, i) => <SkeletonBox key={i} className="h-[68px]" />)}
            </div>
          )}
          {!hasNextPage && allProblems.length > 0 && (
            <div className="mono text-[11px] text-ink-muted mt-3 text-center">— all problems loaded —</div>
          )}
        </div>

        <div className="min-w-0">
          {!selected ? (
            <div className="rounded-[14px] border border-dashed border-line bg-paper py-16 text-center mono text-sm text-ink-muted animate-fade-in">
              Select a problem to view its ascent history.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-[14px] border border-line bg-white p-5 animate-fade-in-up stagger-2 hover-lift">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[18px] font-semibold">{selected.title}</h2>
                    <div className="mono text-xs text-ink-muted mt-1">{selected.difficulty} • {(selected.patterns ?? []).join(", ") || "—"} • <a href={selected.leetcode_url} target="_blank" className="underline decoration-dotted">{selected.leetcode_url}</a></div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className="mono text-xs border border-line rounded-full px-2.5 py-1 bg-paper">{attempts.length} attempt{attempts.length !== 1 ? "s" : ""}</span>
                    {selectedMastery && (
                      <span
                        className={`mono text-[11px] rounded-full px-2.5 py-1 border ${selectedMastery.mastered ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-line bg-white text-ink-muted"}`}
                        title="A clean redo is a solve at Tier 0–1. How much help you needed sets how many it takes."
                      >
                        {selectedMastery.mastered
                          ? "Mastered — no more redos"
                          : `${Math.min(selectedMastery.done, selectedMastery.required)}/${selectedMastery.required} clean redos to master`}
                      </span>
                    )}
                  </div>
                </div>
                {selected.constraints_text && <pre className="mt-3 mono text-xs bg-paper border border-line rounded-xl p-3 whitespace-pre-wrap">{selected.constraints_text}</pre>}
              </div>

              {attemptsError ? <ApiErrorBanner error={attemptsError} onRetry={() => refetchAttempts()} /> :
               loadingAttempts ? (
                 <div className="space-y-3">
                   <SkeletonBox className="h-5 w-48" />
                   <SkeletonList rows={3} />
                 </div>
               ) : attempts.length === 0 ? (
                 <div className="rounded-[14px] border border-dashed border-line bg-paper py-12 text-center mono text-sm text-ink-muted">No ascents yet for this problem. Start a session.</div>
               ) : (
                 <>
                   <div className="rounded-[14px] border border-line bg-white p-5 animate-fade-in-up stagger-3 hover-lift">
                     <h3 className="text-[15px] font-semibold">Approach diff — reasoning over time</h3>
                     <p className="mono text-xs text-ink-muted mt-1">Brute-force and optimized notes side-by-side per attempt. This is the &ldquo;how my thinking improved&rdquo; view.</p>
                     <div className="mt-4 space-y-4">
                       {attempts.map((a, idx) => (
                         <div key={a.id} className="rounded-xl border border-line overflow-hidden hover-lift animate-fade-in-up" style={{ animationDelay: `${idx * 80}ms` }}>
                           <div className="flex items-center justify-between gap-2 bg-paper px-3 py-2 border-b border-line">
                             <div className="mono text-xs">Attempt #{attempts.length - idx} • {a.attempted_at ? new Date(a.attempted_at).toLocaleDateString() : "—"} • {a.mode.replace("_", " ")} • conf {a.confidence_before ?? "—"}/5</div>
                             <div className="flex items-center gap-2">
                               <span className="mono text-[11px] text-ink-muted">intake {Math.floor((a.intake_seconds || 0) / 60)}m { (a.intake_seconds || 0) % 60}s • solve {Math.floor((a.solve_seconds || 0) / 60)}m {(a.solve_seconds || 0) % 60}s</span>
                               <TierBadge tier={a.tier_reached} size="xs" />
                             </div>
                           </div>
                           <div className="grid md:grid-cols-2 gap-0 divide-y md:divide-y-0 md:divide-x divide-line">
                             <div className="p-3">
                               <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Brute-force</div>
                               {a.brute_force_notes
                                 ? <MarkdownPreview value={a.brute_force_notes} className="text-sm leading-relaxed mt-1 min-h-[48px]" />
                                 : <div className="text-sm leading-relaxed mt-1 min-h-[48px]"><span className="text-ink-muted italic">— not captured</span></div>}
                             </div>
                             <div className="p-3 bg-[#FDFBF7]">
                               <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Optimized approach</div>
                               {a.optimized_approach_notes
                                 ? <MarkdownPreview value={a.optimized_approach_notes} className="text-sm leading-relaxed mt-1 min-h-[48px]" />
                                 : <div className="text-sm leading-relaxed mt-1 min-h-[48px]"><span className="text-ink-muted italic">— not captured</span></div>}
                             </div>
                           </div>
                           {a.thinking_log && a.thinking_log.length > 0 && (
                             <div className="px-3 py-2 bg-paper border-t border-line">
                               <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Thinking transcript ({a.thinking_log.length})</div>
                               <div className="mt-1.5 flex flex-wrap gap-1.5">
                                 {a.thinking_log.map((t, i) => (
                                   <span key={i} className="mono text-[11px] bg-white border border-line rounded-full px-2 py-1">{t.note}</span>
                                 ))}
                               </div>
                             </div>
                           )}
                           {a.code_submission && <pre className="mono text-xs bg-ink text-white p-3 overflow-auto max-h-[200px]">{a.code_submission}</pre>}
                           <div className="px-3 py-2 flex items-center gap-2 mono text-[11px] text-ink-muted border-t border-line bg-white">
                             <span>Outcome: <b className="text-ink">{a.outcome}</b></span>
                             <span>• debug {a.debug_attempts_count}/2</span>
                           </div>
                         </div>
                       ))}
                     </div>
                   </div>

                   {attempts.length > 1 && (
                     <div className="rounded-xl border border-line-strong bg-[#F7F3EA] p-4 animate-fade-in-up" style={{ animationDelay: `${attempts.length * 80 + 120}ms` }}>
                       <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Evolution signal</div>
                       <div className="text-sm leading-relaxed mt-1">
                         First attempt: <TierBadge tier={attempts[attempts.length - 1].tier_reached} size="xs" /> → Latest: <TierBadge tier={attempts[0].tier_reached} size="xs" />.
                         {attempts[0].tier_reached < attempts[attempts.length - 1].tier_reached ? " Tier improved — methodology is working." : attempts[0].tier_reached === attempts[attempts.length - 1].tier_reached ? " Tier held steady — consistency is mastery." : " Tier drifted — check if redo interval was too long."}
                       </div>
                     </div>
                   )}
                 </>
               )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
