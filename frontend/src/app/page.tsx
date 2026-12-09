"use client";
import Link from "next/link";
import { API_URL } from "@/lib/api";
import { useRedoQueue, usePatternStats, useAttempts } from "@/lib/queries";
import TierBadge from "@/components/ui/TierBadge";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import { SkeletonBox, SkeletonList, SkeletonLine } from "@/components/ui/Skeleton";
import DailyMotivation from "@/components/motivation/DailyMotivation";
import UnderratedMoveSection from "@/components/motivation/UnderratedMoveSection";

function formatSeconds(s?: number | null) {
  if (!s && s !== 0) return "—";
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}m ${sec}s`;
}

export default function Dashboard() {
  const { data: redoData, isLoading: redoLoading, error: redoError, refetch: refetchRedo, isFetching: redoFetching } = useRedoQueue();
  const { data: patternsData, isLoading: patLoading, error: patError, refetch: refetchPat } = usePatternStats();
  const { data: attemptsAll, isLoading: attLoading, error: attError, refetch: refetchAtt } = useAttempts();
  const redo = redoData ?? [];
  const patterns = patternsData ?? [];
  const attempts = (attemptsAll ?? []).slice(0, 6);

  const loading = redoLoading || patLoading || attLoading;
  const error = (redoError as any)?.message || (patError as any)?.message || (attError as any)?.message || null;
  const refetchAll = () => { refetchRedo(); refetchPat(); refetchAtt(); };

  const decaying = [...patterns].sort((a,b)=>(a.decay_score||0)-(b.decay_score||0)).slice(0,3).filter(p=>p.total_attempts>0);
  const todayStr = new Date().toISOString().split("T")[0];
  const dueToday = redo.filter(r => r.due_date <= todayStr);

  if (loading) return (
    <div className="space-y-8">
      <div className="rounded-[14px] border border-line bg-white p-6 sm:p-8">
        <SkeletonLine w="28%" />
        <SkeletonLine w="42%" className="h-7 mt-3 bg-paper" />
        <SkeletonLine w="78%" className="mt-3" />
        <div className="grid grid-cols-3 gap-3 mt-6 pt-6 border-t border-line/60">
          <SkeletonBox className="h-[88px]" />
          <SkeletonBox className="h-[88px]" />
          <SkeletonBox className="h-[88px]" />
        </div>
      </div>
      <div className="grid lg:grid-cols-[1.35fr_0.85fr] gap-6">
        <div className="rounded-[14px] border border-line bg-white p-5">
          <SkeletonLine w="36%" />
          <SkeletonList rows={3} />
        </div>
        <div className="rounded-[14px] border border-line bg-white p-5">
          <SkeletonLine w="40%" />
          <SkeletonList rows={3} />
        </div>
      </div>
    </div>
  );
  if (error) return (
    <div className="space-y-6">
      <ApiErrorBanner error={error} onRetry={refetchAll} />
      <div className="mono text-xs text-ink-muted text-center">Tried API: {API_URL} • <a href="/session" className="underline">Session still works offline</a></div>
    </div>
  );

  return (
    <div className="space-y-8">
      {/* Daily Motivation — slim strip, sets the tone before the hero loads.
          Never blocks or errors the page; falls back to a local quote if the
          backend/external source is unavailable. */}
      <DailyMotivation />

      <UnderratedMoveSection attempts={attemptsAll ?? []} />


      <div className="border border-line rounded-[14px] bg-white p-6 sm:p-8 animate-fade-in-up hover-lift">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="animate-fade-in-up stagger-1">
            <div className="mono text-[11px] tracking-[0.18em] text-ink-muted uppercase"> Leetcode Campaign</div>
            <h1 className="text-[28px] sm:text-[34px] font-semibold leading-none mt-2">Practice Logbook</h1>
          </div>
          <div className="flex flex-col gap-2 animate-fade-in-up stagger-2">
            <Link href="/session" className="inline-flex items-center justify-center rounded-full bg-ink text-white px-5 py-2.5 text-sm font-medium hover:bg-black transition hover-lift">
              Start new session →
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mt-6 pt-6 border-t border-line">
          <div className="rounded-xl bg-paper border border-line p-4 animate-fade-in-up stagger-1 hover-lift">
            <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Ready to revisit</div>
            <div className="text-[24px] font-serif font-semibold leading-none mt-1">{redo.length}</div>
            <div className="text-xs text-ink-muted mt-1">{dueToday.length} due today — sorted by tier, not shame.</div>
          </div>
          <div className="rounded-xl bg-paper border border-line p-4 animate-fade-in-up stagger-2 hover-lift">
            <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Total ascents</div>
            <div className="text-[24px] font-serif font-semibold leading-none mt-1">{attempts.length < 6 ? attempts.length : `${attempts.length}+`}</div>
            <div className="text-xs text-ink-muted mt-1">Tier 0–1 rate across all patterns</div>
          </div>
          <div className="rounded-xl bg-paper border border-line p-4 animate-fade-in-up stagger-3 hover-lift">
            <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Most faded pattern</div>
            <div className="text-[14px] font-medium leading-tight mt-1">{decaying[0]?.pattern || "— no data yet"}</div>
            <div className="text-xs text-ink-muted mt-1">{decaying[0] ? `decay ${(decaying[0].decay_score||0).toFixed(2)} • ${decaying[0].tier_0_1_rate*100|0}% T0–1` : "Log attempts to see decay."}</div>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1.35fr_0.85fr] gap-6">
        <div className="rounded-[14px] border border-line bg-white p-5 animate-fade-in-up stagger-2 hover-lift">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[18px] font-semibold">Ready to revisit</h2>
            <Link href="/redo" className="mono text-xs text-ink-muted hover:text-ink underline decoration-dotted">Open full queue →</Link>
          </div>
          <p className="text-xs text-ink-muted mt-1">Sorted by tier (highest needs attention first). Missed days simply shift forward — no overdue guilt.</p>
          <div className="mt-4 space-y-2">
            {redo.slice(0,5).map((r, idx) => (
              <div key={r.id} className="flex items-center gap-3 rounded-xl border border-line bg-paper px-3 py-3 hover-lift animate-fade-in-up" style={{animationDelay: `${idx*60}ms`}}>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{r.problem_title}</div>
                  <div className="mono text-[11px] text-ink-muted">{r.difficulty} • {(r.patterns||[]).join(", ") || "—"} • due {r.due_date}</div>
                </div>
                <TierBadge tier={r.tier_at_creation||0} size="xs" />
              </div>
            ))}
            {redo.length===0 && <div className="mono text-sm text-ink-muted py-6 text-center border border-dashed border-line rounded-xl">No revisits queued. Log a session to generate your first redo.</div>}
          </div>
        </div>

        <div className="rounded-[14px] border border-line bg-white p-5 animate-fade-in-up stagger-3 hover-lift">
          <h2 className="text-[18px] font-semibold">Recent ascents</h2>
          <p className="text-xs text-ink-muted mt-1">Your last attempts — approach notes evolve across retries.</p>
          <div className="mt-4 space-y-2">
            {attempts.map((a, idx) => (
              <div key={a.id} className="rounded-xl border border-line px-3 py-3 flex items-center gap-3 hover-lift animate-fade-in-up" style={{animationDelay: `${idx*70}ms`}}>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">Problem #{a.problem_id} • {a.mode.replace("_"," ")}</div>
                  <div className="mono text-[11px] text-ink-muted">{new Date(a.attempted_at||"").toLocaleDateString()} • intake {formatSeconds(a.intake_seconds)} • solve {formatSeconds(a.solve_seconds)}</div>
                </div>
                <TierBadge tier={a.tier_reached} size="xs" />
              </div>
            ))}
            {attempts.length===0 && <div className="mono text-sm text-ink-muted py-6 text-center border border-dashed border-line rounded-xl">No ascents yet. Start a session.</div>}
          </div>
          <Link href="/problems" className="mt-4 inline-flex text-xs mono text-ink-muted hover:text-ink underline decoration-dotted">View approach evolution →</Link>
        </div>
      </div>

      <div className="rounded-[14px] border border-line-strong bg-[#F7F3EA] p-6 animate-fade-in-up stagger-4">
        <div className="mono text-[11px] tracking-[0.16em] uppercase text-ink-muted">The ladder — how we grade</div>
        <div className="grid sm:grid-cols-5 gap-3 mt-3">
          {[
            ["T0", "From understanding alone, no hint. Redo 14d."],
            ["T1", "Pattern tag only (e.g. 'Sliding Window'). 14d."],
            ["T2", "One hint sentence / key insight. 7d."],
            ["T3", "Watched approach, then coded alone. 3d + 7d."],
            ["T4", "Full solution, transcribed with narration. 3d + 7d."],
          ].map(([t,d],i)=> (
            <div key={t} className="rounded-xl bg-white border border-line p-3 hover-lift animate-fade-in-up" style={{animationDelay: `${i*80}ms`}}>
              <div className={`inline-flex rounded-full border px-2 py-0.5 mono text-[10px] tier-${i}`}>{t}</div>
              <div className="text-xs leading-relaxed text-ink-muted mt-2">{d}</div>
            </div>
          ))}
        </div>
        <div className="mono text-[11px] text-ink-muted mt-4 leading-relaxed">
          Two clocks: <b className="text-ink">Intake</b> (reading + I/O/Constraints/Examples) and <b className="text-ink">Solve</b> run independently. Wrong/TLE allows exactly 2 self-debugs (~5 min tracked) before Tier 4. Tier 4 has a 20-minute soft cap — “unresolved — revisit tomorrow” is a first-class, non-failure status.
        </div>
      </div>
    </div>
  );
}