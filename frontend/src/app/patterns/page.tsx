"use client";
import { useState } from "react";
import { PatternStat } from "@/lib/api";
import { usePatternStats } from "@/lib/queries";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import EmptyIcon from "@/components/ui/EmptyIcon";
import InsightsTabs from "@/components/insights/InsightsTabs";
import { SkeletonList, SkeletonRadar } from "@/components/ui/Skeleton";
import { GroupSelect } from "@/components/groups/GroupSelect";
import MasteryMap, { MasteryLegend, dotColor, masteryPercent } from "@/components/insights/MasteryMap";


export default function PatternsPage() {
  const [group, setGroup] = useState("neetcode-150");
  const { data: statsData, isLoading, error, refetch } = usePatternStats(group);
  const [active, setActive] = useState<string | null>(null);
  const stats = (statsData ?? []) as PatternStat[];
  // Fixed order so the shape stays put between visits.
  const mapData = [...stats].sort((a, b) => a.pattern.localeCompare(b.pattern));
  const rows = [...stats].sort((a, b) => (a.map_level ?? 0) - (b.map_level ?? 0) || a.pattern.localeCompare(b.pattern));

  const picker = <GroupSelect value={group} onChange={setGroup} />;

  return (
    <div className="space-y-4">
      <InsightsTabs right={picker} />
      {error ? (
        <ApiErrorBanner error={(error as any)?.message || String(error)} onRetry={() => refetch()} />
      ) : isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] gap-4">
          <div className="rounded-lg border border-line bg-white p-4"><SkeletonRadar /></div>
          <div className="rounded-lg border border-line bg-white p-4"><SkeletonList rows={8} /></div>
        </div>
      ) : stats.length === 0 ? (
        <div className="rounded-lg border border-line bg-white"><EmptyIcon kind="chart" label="No data yet" className="py-16" /></div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)] gap-4 items-start">
          {/* min-w-0: a zoomed map scrolls inside its card instead of widening the page. */}
          <section className="min-w-0 rounded-lg border border-line bg-white p-4">
            <MasteryMap data={mapData} active={active} onActive={setActive} />
            <MasteryLegend className="mt-3" />
          </section>

          <section className="rounded-lg border border-line bg-white overflow-hidden">
            <div className="flex items-center px-4 h-10 border-b border-line bg-[#FBFBFC]">
              <h2 className="text-[13px] font-semibold">Patterns</h2>
            </div>
            <ul>
              {rows.map((s) => {
                const pct = masteryPercent(s);
                const on = s.pattern === active;
                return (
                  <li
                    key={s.pattern}
                    onMouseEnter={() => setActive(s.pattern)}
                    onMouseLeave={() => setActive(null)}
                    className={`grid grid-cols-[minmax(0,1fr)_minmax(56px,180px)_2.75rem] items-center gap-3 sm:gap-4 px-4 py-3 border-b border-line/70 last:border-0 ${on ? "bg-paper" : ""}`}
                  >
                    <span className={`min-w-0 text-[14px] truncate ${s.map_level ? "font-medium" : "text-ink-muted"}`}>{s.pattern}</span>
                    <span
                      className="h-2 rounded-full bg-[#EFF1F3] overflow-hidden"
                      role="progressbar"
                      aria-label={`${s.pattern} progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={pct}
                    >
                      <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: dotColor(s) }} />
                    </span>
                    <span className="text-right text-[13px] font-semibold tabular-nums" style={{ color: s.map_level || s.at_ceiling ? dotColor(s) : "#8C959F" }}>{pct}%</span>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
