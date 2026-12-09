"use client";
import { useState } from "react";
import { PatternStat } from "@/lib/api";
import { usePatternStats } from "@/lib/queries";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import EmptyIcon from "@/components/ui/EmptyIcon";
import InsightsTabs from "@/components/insights/InsightsTabs";
import { SkeletonList, SkeletonRadar } from "@/components/ui/Skeleton";
import MasteryMap, { dotColor, ringCount, ringProgress } from "@/components/insights/MasteryMap";

type ListSlug = "neetcode-150" | "leetcode-practice" | "sql-practice" | "all";

const LISTS: { v: ListSlug; label: string }[] = [
  { v: "neetcode-150", label: "NeetCode 150" },
  { v: "leetcode-practice", label: "Daily Practice" },
  { v: "sql-practice", label: "SQL Practice" },
  { v: "all", label: "All lists" },
];

export default function PatternsPage() {
  const [list, setList] = useState<ListSlug>("neetcode-150");
  const { data: statsData, isLoading, error, refetch } = usePatternStats(list);
  const [active, setActive] = useState<string | null>(null);
  const stats = (statsData ?? []) as PatternStat[];
  // Fixed order so the shape stays put between visits.
  const mapData = [...stats].sort((a, b) => a.pattern.localeCompare(b.pattern));
  const rows = [...stats].sort((a, b) => (a.map_level ?? 0) - (b.map_level ?? 0) || a.pattern.localeCompare(b.pattern));

  const picker = (
    <select value={list} onChange={(e) => setList(e.target.value as ListSlug)} aria-label="List" className="rounded-md border border-line-strong bg-white px-2.5 py-1.5 text-[13px]">
      {LISTS.map((l) => <option key={l.v} value={l.v}>{l.label}</option>)}
    </select>
  );

  return (
    <div className="space-y-4">
      <InsightsTabs right={picker} />
      {error ? (
        <ApiErrorBanner error={(error as any)?.message || String(error)} onRetry={() => refetch()} />
      ) : isLoading ? (
        <div className="grid lg:grid-cols-[minmax(0,440px)_1fr] gap-4">
          <div className="rounded-lg border border-line bg-white p-4"><SkeletonRadar /></div>
          <div className="rounded-lg border border-line bg-white p-4"><SkeletonList rows={8} /></div>
        </div>
      ) : stats.length === 0 ? (
        <div className="rounded-lg border border-line bg-white"><EmptyIcon kind="chart" label="No data yet" className="py-16" /></div>
      ) : (
        <div className="grid xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)] gap-4 items-start">
          <section className="rounded-lg border border-line bg-white p-4">
            <MasteryMap data={mapData} active={active} onActive={setActive} />
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-muted">
              <span>Rings: 5, 10, 20, 40, 80, 100% of each pattern&apos;s problems (at most 100)</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#2DA44E]" />outer ring reached</span>
            </div>
          </section>

          <section className="rounded-lg border border-line bg-white overflow-hidden">
            <div
              className="flex items-center px-4 h-10 border-b border-line bg-[#FBFBFC]"
              title="A problem counts once you master it. The curve moves in even steps inside the ring you are on, and passed rings stay passed."
            >
              <h2 className="text-[13px] font-semibold">Patterns</h2>
              <span className="ml-auto text-[12px] text-ink-muted">least progress first</span>
            </div>
            <ul>
              {rows.map((s) => {
                const v = Math.max(0, Math.min(1, (s.map_level ?? 0) / ringCount(s)));
                const on = s.pattern === active;
                return (
                  <li
                    key={s.pattern}
                    onMouseEnter={() => setActive(s.pattern)}
                    onMouseLeave={() => setActive(null)}
                    title={`${ringProgress(s)} · raw mastery ${Math.round(s.avg_peak_weight ?? 0)}/100 (average of best weights)`}
                    className={`grid grid-cols-[minmax(0,1fr)_minmax(80px,160px)_64px] items-center gap-3 px-4 py-2.5 border-b border-line/70 last:border-0 ${on ? "bg-paper" : ""}`}
                  >
                    <span className="min-w-0">
                      <span className={`block text-[14px] truncate ${s.map_level ? "font-medium" : "text-ink-muted"}`}>{s.pattern}</span>
                      <span className="block text-[12px] text-ink-muted truncate">{ringProgress(s)}</span>
                    </span>
                    <span className="relative h-2 rounded-full bg-[#EFF1F3] overflow-hidden" aria-hidden>
                      <span className="block h-full rounded-full" style={{ width: `${v * 100}%`, background: dotColor(s) }} />
                      {Array.from({ length: ringCount(s) - 1 }, (_, k) => (
                        <span key={k} className="absolute inset-y-0 w-px bg-white" style={{ left: `${((k + 1) / ringCount(s)) * 100}%` }} />
                      ))}
                    </span>
                    <span className="text-[12px] text-right tabular-nums text-ink-muted">
                      <span className="text-[13px] text-ink">{s.mastered_count ?? 0}</span>/{s.map_count ?? 0}
                    </span>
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
