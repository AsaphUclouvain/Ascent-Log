"use client";
import type { Calibration } from "@/lib/api";
import { useCalibration } from "@/lib/queries";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import EmptyIcon from "@/components/ui/EmptyIcon";
import TierBadge from "@/components/ui/TierBadge";
import InsightsTabs from "@/components/insights/InsightsTabs";
import { Bone, BoneText, Loading, boneWidth } from "@/components/ui/Skeleton";
import StatCard from "@/components/ui/StatCard";
import { SECTION_SCROLL } from "@/components/ui/scrollArea";

/** The server sends points in no set order; the Recent list wants the newest first. */
function newestFirst(points: Calibration["points"]) {
  return [...points].sort((a, b) => (b.attempted_at ?? "").localeCompare(a.attempted_at ?? ""));
}

/**
 * Confidence (across) against tier reached (down). Well calibrated = the
 * darker cells run from bottom-left (low confidence, needed help) to
 * top-right (high confidence, clean solve).
 */
function Grid({ points }: { points: Calibration["points"] }) {
  const counts = Array.from({ length: 5 }, () => Array(5).fill(0) as number[]);
  for (const p of points) {
    const c = Math.min(5, Math.max(1, p.confidence_before)) - 1;
    const t = Math.min(4, Math.max(0, p.tier_reached));
    counts[t][c] += 1;
  }
  const max = Math.max(1, ...counts.flat());
  return (
    <div className="grid grid-cols-[36px_repeat(5,minmax(0,1fr))] gap-1.5">
      <span />
      {[1, 2, 3, 4, 5].map((c) => (
        <span key={c} className="text-center text-[12px] text-ink-muted">{c}</span>
      ))}
      {counts.map((row, t) => (
        <div key={t} className="contents">
          <span className="flex items-center"><TierBadge tier={t} size="xs" /></span>
          {row.map((n, c) => {
            const diag = c === 4 - t;
            return (
              <div
                key={c}
                title={`Confidence ${c + 1}, T${t}: ${n} ${n === 1 ? "ascent" : "ascents"}`}
                className={`h-11 rounded-md flex items-center justify-center text-[13px] tabular-nums ${diag ? "ring-1 ring-inset ring-line-strong" : ""}`}
                style={{ background: n ? `rgb(var(--c-accent) / ${0.12 + 0.75 * (n / max)})` : "var(--surface-2)", color: n / max > 0.55 ? "#FFFFFF" : "var(--ink)" }}
              >
                {n || ""}
              </div>
            );
          })}
        </div>
      ))}
      <span />
      <span className="col-span-5 text-center text-[12px] text-ink-muted mt-1">Confidence before starting</span>
    </div>
  );
}

/** Four stat cards: two per row on phones, one row from large screens up. */
const RECENT_ROW = "flex items-center gap-3 px-4 py-2 border-b border-line/70 last:border-0 text-[14px]";
const STATS_GRID = "grid grid-cols-2 lg:grid-cols-4 gap-3";

export default function CalibrationPage() {
  const { data, isLoading, error, refetch } = useCalibration();

  return (
    <div className="space-y-4">
      <InsightsTabs />
      {error ? (
        <ApiErrorBanner error={(error as any).message || String(error)} onRetry={() => refetch()} />
      ) : !isLoading && (!data || data.points.length === 0) ? (
        <div className="rounded-lg border border-line bg-surface"><EmptyIcon kind="chart" label="No data yet" className="py-16" /></div>
      ) : (
        <>
          <div className={STATS_GRID}>
            <StatCard
              loading={!data}
              label="Well calibrated"
              value={data?.well_calibrated_rate != null ? `${Math.round(data.well_calibrated_rate * 100)}%` : "—"}
              sub="guess matched the result, aim above 60%"
            />
            <StatCard
              loading={!data}
              label="Calibration"
              value={data?.correlation != null ? data.correlation.toFixed(2) : "—"}
              sub={!data ? undefined : data.correlation != null ? "aim for 0.4 to 0.7" : "needs 5 ascents"}
            />
            <StatCard loading={!data} label="Confidence when clean" value={data?.avg_confidence_when_tier01 != null ? String(data.avg_confidence_when_tier01) : "—"} sub="T0–T1, higher is better" />
            <StatCard loading={!data} label="Confidence when stuck" value={data?.avg_confidence_when_tier34 != null ? String(data.avg_confidence_when_tier34) : "—"} sub="T3–T4, lower is better" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4 items-start">
            <section className="rounded-lg border border-line bg-surface overflow-hidden">
              <div className="flex items-center px-4 h-10 border-b border-line bg-surface-2" title="Each cell counts ascents. Outlined cells are where a well-calibrated guess lands.">
                <h2 className="text-[13px] font-semibold">Confidence vs tier</h2>
                {data
                  ? <span className="ml-auto text-[12px] text-ink-muted">{data.points.length} ascents</span>
                  : <BoneText className="ml-auto w-16 text-[12px]" />}
              </div>
              {/* While loading, the empty grid pulses in place of the counts. */}
              <div className={`p-4 ${data ? "" : "skeleton-pulse"}`} aria-busy={!data}><Grid points={data?.points ?? []} /></div>
            </section>

            <section className="rounded-lg border border-line bg-surface overflow-hidden">
              <div className="flex items-center px-4 h-10 border-b border-line bg-surface-2">
                <h2 className="text-[13px] font-semibold">Recent</h2>
              </div>
              {!data ? (
                <Loading label="Loading recent ascents" className={`${SECTION_SCROLL} !overflow-hidden`}>
                  {Array.from({ length: 9 }, (_, i) => (
                    <div key={i} className={RECENT_ROW}>
                      <BoneText className="w-6 text-[12px]" />
                      <span className="text-ink-muted/50">→</span>
                      <Bone className="h-[22px] w-7 rounded-md" />
                      <BoneText className="flex-1" w={boneWidth(i)} />
                    </div>
                  ))}
                </Loading>
              ) : (
              <ul className={SECTION_SCROLL} tabIndex={0} aria-label="Recent ascents">
                {newestFirst(data.points).map((p) => (
                  <li key={p.attempt_id} className={RECENT_ROW}>
                    <span className="mono text-[12px] text-ink-muted w-6" title="Confidence before">{p.confidence_before}</span>
                    <span className="text-ink-muted">→</span>
                    <TierBadge tier={p.tier_reached} size="xs" />
                    <span className="flex-1 truncate">{p.problem_title}</span>
                  </li>
                ))}
              </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
