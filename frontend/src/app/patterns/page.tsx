"use client";
import { useState } from "react";
import { PatternStat } from "@/lib/api";
import { usePatternStats } from "@/lib/queries";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import EmptyIcon from "@/components/ui/EmptyIcon";
import InsightsTabs from "@/components/insights/InsightsTabs";
import { SkeletonList, SkeletonRadar } from "@/components/ui/Skeleton";
import MasteryMap, { MasteryLegend, dotColor, masteryPercent } from "@/components/insights/MasteryMap";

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
                    className={`grid grid-cols-[minmax(0,1fr)_minmax(96px,180px)] items-center gap-4 px-4 py-3 border-b border-line/70 last:border-0 ${on ? "bg-paper" : ""}`}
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
