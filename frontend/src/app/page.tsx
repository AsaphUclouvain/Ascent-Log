"use client";
import Link from "next/link";
import { useRedoQueue, usePatternStats, useAttempts, useMastery } from "@/lib/queries";
import { localDateString } from "@/lib/dates";
import { useAuth } from "@/components/layout/AuthProvider";
import TierBadge from "@/components/ui/TierBadge";
import MasteryDots from "@/components/ui/MasteryDots";
import EmptyIcon from "@/components/ui/EmptyIcon";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import { SkeletonBox, SkeletonList, SkeletonLine } from "@/components/ui/Skeleton";
import DailyMotivation from "@/components/motivation/DailyMotivation";

function minutes(s?: number | null) {
  if (s == null) return "—";
  return `${Math.max(1, Math.round(s / 60))} min`;
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function shortDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="rounded-lg border border-line bg-white px-4 py-3">
      <div className="text-[12px] text-ink-muted">{label}</div>
      <div className="text-[22px] font-bold leading-tight mt-0.5 truncate">{value}</div>
      {sub && <div className="text-[12px] text-ink-muted truncate">{sub}</div>}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { data: redoData, isLoading: redoLoading, error: redoError, refetch: refetchRedo } = useRedoQueue();
  const { data: patternsData, isLoading: patLoading, error: patError, refetch: refetchPat } = usePatternStats();
  const { data: attemptsAll, isLoading: attLoading, error: attError, refetch: refetchAtt } = useAttempts();
  const { data: masteryData } = useMastery();
  const redo = redoData ?? [];
  const patterns = patternsData ?? [];
  const allAttempts = attemptsAll ?? [];
  const attempts = allAttempts.slice(0, 6);
  const masteredCount = (masteryData ?? []).filter((m) => m.mastered).length;

  const loading = redoLoading || patLoading || attLoading;
  const error = (redoError as any)?.message || (patError as any)?.message || (attError as any)?.message || null;
  const refetchAll = () => { refetchRedo(); refetchPat(); refetchAtt(); };

  const faded = [...patterns].filter((p) => p.total_attempts > 0).sort((a, b) => (a.decay_score || 0) - (b.decay_score || 0))[0];
  const todayStr = localDateString();
  const dueToday = redo.filter((r) => r.due_date <= todayStr);
  const solveTimes = allAttempts.map((a) => a.solve_seconds).filter((s) => s > 0);
  const avgSolve = solveTimes.length ? solveTimes.reduce((a, b) => a + b, 0) / solveTimes.length : null;
  const name = user?.display_name || "";

  if (loading) return (
    <div className="space-y-6">
      <SkeletonLine w="30%" className="h-7" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => <SkeletonBox key={i} className="h-[76px]" />)}
      </div>
      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-4">
        <div className="rounded-lg border border-line bg-white p-4"><SkeletonList rows={4} /></div>
        <div className="rounded-lg border border-line bg-white p-4"><SkeletonList rows={4} /></div>
      </div>
    </div>
  );
  if (error) return <ApiErrorBanner error={error} onRetry={refetchAll} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[24px] font-bold leading-tight">{greeting()}{name ? `, ${name}` : ""}</h1>
          <DailyMotivation />
        </div>
        <Link href="/session" className="inline-flex items-center rounded-md bg-accent text-white px-4 py-2 text-sm font-semibold hover:bg-accent-dark transition">
          Start session
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Due today" value={dueToday.length} sub={`${redo.length} in queue`} />
        <Stat label="Mastered" value={masteredCount} sub={`${(masteryData ?? []).length - masteredCount} in progress`} />
        <Stat label="Ascents" value={allAttempts.length} sub={avgSolve != null ? `avg solve ${minutes(avgSolve)}` : undefined} />
        <Stat label="Most faded" value={<span className="text-[16px]">{faded?.pattern || "—"}</span>} sub={faded ? `${Math.round(faded.tier_0_1_rate * 100)}% clean` : undefined} />
      </div>

      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-4">
        <section className="rounded-lg border border-line bg-white">
          <div className="flex items-center justify-between px-4 h-11 border-b border-line">
            <h2 className="text-[15px] font-semibold">Due</h2>
            <Link href="/redo" className="text-[13px] text-ink-muted hover:text-accent">Open queue →</Link>
          </div>
          {redo.length === 0 ? (
            <EmptyIcon kind="queue" label="Queue empty" />
          ) : (
            <ul>
              {redo.slice(0, 6).map((r) => (
                <li key={r.id}>
                  <Link href={`/problems/${r.problem_id}/review?attempt_id=${r.attempt_id}`} className="flex items-center gap-3 px-4 py-2.5 border-b border-line/70 last:border-0 hover:bg-paper">
                    <div className="flex-1 min-w-0">
                      <div className="text-[14px] font-medium truncate">{r.problem_title}</div>
                      <div className="text-[12px] text-ink-muted truncate">{(r.patterns || [])[0] || r.difficulty || ""}</div>
                    </div>
                    {r.mastery_required ? <MasteryDots done={r.mastery_done ?? 0} required={r.mastery_required} /> : null}
                    <span className={`text-[12px] w-14 text-right ${r.due_date <= todayStr ? "text-accent font-medium" : "text-ink-muted"}`}>
                      {r.due_date <= todayStr ? "Today" : shortDate(r.due_date)}
                    </span>
                    <TierBadge tier={r.tier_at_creation || 0} size="xs" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border border-line bg-white">
          <div className="flex items-center justify-between px-4 h-11 border-b border-line">
            <h2 className="text-[15px] font-semibold">Recent ascents</h2>
            <Link href="/problems" className="text-[13px] text-ink-muted hover:text-accent">All problems →</Link>
          </div>
          {attempts.length === 0 ? (
            <EmptyIcon kind="attempts" label="No ascents yet" />
          ) : (
            <ul>
              {attempts.map((a) => (
                <li key={a.id}>
                  <Link href={`/problems?problem=${a.problem_id}`} className="flex items-center gap-3 px-4 py-2.5 border-b border-line/70 last:border-0 hover:bg-paper">
                    <div className="flex-1 min-w-0">
                      <div className="text-[14px] font-medium truncate">{a.problem_title || `Problem #${a.problem_id}`}</div>
                      <div className="text-[12px] text-ink-muted">
                        {a.attempted_at ? new Date(a.attempted_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : ""} · {minutes(a.solve_seconds)}
                      </div>
                    </div>
                    <TierBadge tier={a.tier_reached} size="xs" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
