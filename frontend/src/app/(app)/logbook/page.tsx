"use client";
import Link from "next/link";
import { useRedoQueue, usePatternStats, useAttempts, useMastery, useStreak } from "@/lib/queries";
import type { Streak } from "@/lib/api";
import { localDateString, shortDate, userTimeZone } from "@/lib/dates";
import { useAuth } from "@/components/layout/AuthProvider";
import TierBadge from "@/components/ui/TierBadge";
import MasteryMeter from "@/components/ui/MasteryMeter";
import EmptyIcon from "@/components/ui/EmptyIcon";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import { Bone, BoneText, Loading, boneWidth } from "@/components/ui/Skeleton";
import StatCard from "@/components/ui/StatCard";
import DailyMotivation from "@/components/motivation/DailyMotivation";
import ActivityPanel from "@/components/activity/ActivityPanel";
import Card from "@/components/ui/Card";
import { SECTION_SCROLL } from "@/components/ui/scrollArea";
import { History, ListChecks } from "lucide-react";
import { ROUTES, problemsPath, problemReviewPath } from "@/lib/routes";

function minutes(s?: number | null) {
  if (s == null) return "—";
  return `${Math.max(1, Math.round(s / 60))} min`;
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function days(n: number) {
  return `${n} ${n === 1 ? "day" : "days"}`;
}

/** The line under the streak: whether today already counts, and the best run. */
function streakSub(s: Streak) {
  if (s.best === 0) return "Any session counts";
  if (s.today_counted) return `Today counts · best ${days(s.best)}`;
  if (s.current > 0) return `Not yet today · best ${days(s.best)}`;
  return `Best ${days(s.best)}`;
}

const STREAK_HELP = "Days in a row you worked on a problem: a logged attempt, solved or not, or a session you started. A day not over yet never breaks it.";

/** One row of the Due and Recent lists; RowBones draws the same row while loading. */
const ROW = "flex items-center gap-3 px-4 py-2.5 border-b border-line/70 last:border-0";
/** Rows drawn while loading. Loaded, both lists show every entry and scroll inside their card. */
const LIST_ROWS = 6;

/** A card title with its entry count after it, once the count is known. */
function counted(title: string, n?: number) {
  return n == null ? title : <>{title} <span className="font-normal text-ink-muted tabular-nums">· {n}</span></>;
}

function RowBones({ label, trailing }: { label: string; trailing: React.ReactNode }) {
  return (
    <Loading label={label}>
      {Array.from({ length: LIST_ROWS }, (_, i) => (
        <div key={i} className={ROW}>
          <div className="flex-1 min-w-0">
            <BoneText className="text-[14px] font-medium" w={boneWidth(i, 40, 40)} />
            <BoneText className="text-[12px]" w={boneWidth(i + 2, 20, 20)} />
          </div>
          {trailing}
        </div>
      ))}
    </Loading>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { data: redoData, isLoading: redoLoading, error: redoError, refetch: refetchRedo } = useRedoQueue();
  const { data: patternsData, isLoading: patLoading, error: patError, refetch: refetchPat } = usePatternStats();
  const { data: attemptsAll, isLoading: attLoading, error: attError, refetch: refetchAtt } = useAttempts();
  const { data: masteryData } = useMastery();
  const { data: streak, isLoading: streakLoading } = useStreak(userTimeZone());
  const redo = redoData ?? [];
  const patterns = patternsData ?? [];
  const allAttempts = attemptsAll ?? [];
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

  if (error && !loading) return <ApiErrorBanner error={error} onRetry={refetchAll} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {/* Grows from 20rem, so on phones Start session wraps under the greeting and the quote gets the full width. */}
        <div className="min-w-0 flex-1 basis-80">
          <h1 className="text-[24px] font-bold leading-tight">{greeting()}{name ? `, ${name}` : ""}</h1>
          <DailyMotivation />
        </div>
        <Link href={ROUTES.session} className="inline-flex w-full sm:w-auto items-center justify-center rounded-md bg-accent text-white px-4 py-2 text-sm font-semibold hover:bg-accent-dark transition">
          Start session
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard loading={loading} label="Due today" value={dueToday.length} sub={loading ? undefined : `${redo.length} in queue`} />
        <StatCard loading={loading} label="Mastered" value={masteredCount} sub={loading ? undefined : `${(masteryData ?? []).length - masteredCount} in progress`} />
        <StatCard loading={loading} label="Ascents" value={allAttempts.length} sub={avgSolve != null ? `avg solve ${minutes(avgSolve)}` : undefined} />
        <StatCard loading={loading} label="Most faded" value={<span className="text-[16px]">{faded?.pattern || "—"}</span>} sub={faded ? `${Math.round(faded.tier_0_1_rate * 100)}% clean` : undefined} />
        {/* Full width under the 2×2 grid on phones and tablets, a fifth column on desktop. */}
        <StatCard
          className="col-span-2 lg:col-span-1"
          loading={streakLoading}
          label="Streak"
          value={days(streak?.current ?? 0)}
          sub={streak ? streakSub(streak) : undefined}
          title={STREAK_HELP}
        />
      </div>

      <ActivityPanel attempts={attLoading ? undefined : allAttempts} />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4">
        <Card title={counted("Due", loading ? undefined : redo.length)} icon={ListChecks} action={<Link href={ROUTES.redo} className="text-[13px] text-ink-muted hover:text-accent">Open queue →</Link>}>
          {loading ? (
            <RowBones label="Loading the queue" trailing={<><span className="inline-flex items-center gap-2"><Bone className="h-1.5 w-14 rounded-full" /><BoneText className="text-[11px] w-9" /></span><BoneText className="text-[12px] w-14" /><Bone className="h-[22px] w-7 rounded-md" /></>} />
          ) : redo.length === 0 ? (
            <EmptyIcon kind="queue" label="Queue empty" />
          ) : (
            <ul className={SECTION_SCROLL}>
              {redo.map((r) => (
                <li key={r.id}>
                  <Link href={problemReviewPath(String(r.problem_id), r.attempt_id)} className={`${ROW} hover:bg-paper`}>
                    <div className="flex-1 min-w-0">
                      <div className="text-[14px] font-medium truncate">{r.problem_title}</div>
                      <div className="text-[12px] text-ink-muted truncate">{(r.patterns || [])[0] || r.difficulty || ""}</div>
                    </div>
                    {r.mastery_weight != null ? <MasteryMeter weight={r.mastery_weight} mastered={r.mastered} /> : null}
                    <span className={`text-[12px] w-14 text-right ${r.due_date <= todayStr ? "text-accent font-medium" : "text-ink-muted"}`}>
                      {r.due_date <= todayStr ? "Today" : shortDate(r.due_date)}
                    </span>
                    <TierBadge tier={r.tier_at_creation || 0} size="xs" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={counted("Recent ascents", loading ? undefined : allAttempts.length)} icon={History} action={<Link href={ROUTES.problems} className="text-[13px] text-ink-muted hover:text-accent">All problems →</Link>}>
          {loading ? (
            <RowBones label="Loading recent ascents" trailing={<Bone className="h-[22px] w-7 rounded-md" />} />
          ) : allAttempts.length === 0 ? (
            <EmptyIcon kind="attempts" label="No ascents yet" />
          ) : (
            <ul className={SECTION_SCROLL}>
              {allAttempts.map((a) => (
                <li key={a.id}>
                  <Link href={problemsPath(a.problem_id)} className={`${ROW} hover:bg-paper`}>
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
        </Card>
      </div>
    </div>
  );
}
