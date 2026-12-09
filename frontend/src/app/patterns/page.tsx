"use client";
import { useState } from "react";
import { PatternStat } from "@/lib/api";
import { usePatternStats } from "@/lib/queries";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import EmptyIcon from "@/components/ui/EmptyIcon";
import InsightsTabs from "@/components/insights/InsightsTabs";
import { SkeletonList, SkeletonRadar } from "@/components/ui/Skeleton";

type ListSlug = "neetcode-150" | "leetcode-practice" | "sql-practice" | "all";

// One signal: map_score (mastery × recency × evidence), falling back to decay_score.
const score = (s: PatternStat) => s.map_score ?? s.decay_score ?? 0;

function barColor(v: number, low: boolean) {
  if (low) return "#C4CCD4";
  if (v < 0.2) return "#CF222E";
  if (v < 0.4) return "#FB8F44";
  if (v < 0.6) return "#D4A72C";
  if (v < 0.8) return "#54AEFF";
  return "#2DA44E";
}

function Radar({ data }: { data: PatternStat[] }) {
  const size = 400;
  const cx = size / 2, cy = size / 2;
  const radius = 130;
  const N = data.length || 1;
  const angle = (i: number) => (Math.PI * 2 * i) / N - Math.PI / 2;
  const points = data.map((d, i) => {
    const r = radius * Math.max(0, Math.min(1, score(d)));
    return [cx + r * Math.cos(angle(i)), cy + r * Math.sin(angle(i))];
  });
  return (
    <svg viewBox={`-70 -10 ${size + 140} ${size + 20}`} className="w-full max-w-[460px] mx-auto" role="img" aria-label="Pattern strength radar">
      {[0.25, 0.5, 0.75, 1].map((g) => (
        <circle key={g} cx={cx} cy={cy} r={radius * g} fill="none" stroke="#E5E7EB" />
      ))}
      {data.map((_, i) => (
        <line key={i} x1={cx} y1={cy} x2={cx + radius * Math.cos(angle(i))} y2={cy + radius * Math.sin(angle(i))} stroke="#EEF0F2" />
      ))}
      <polygon points={points.map((p) => p.join(",")).join(" ")} fill="rgba(232,89,12,0.15)" stroke="#E8590C" strokeWidth={2} />
      {points.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={3} fill={data[i].is_low_confidence ? "#C4CCD4" : "#E8590C"} />
      ))}
      {data.map((d, i) => {
        const a = angle(i);
        const x = cx + (radius + 16) * Math.cos(a);
        const y = cy + (radius + 16) * Math.sin(a);
        const anchor = Math.abs(Math.cos(a)) < 0.2 ? "middle" : Math.cos(a) > 0 ? "start" : "end";
        return (
          <text key={d.pattern} x={x} y={y} textAnchor={anchor} dominantBaseline="middle" fontSize={11} fill={d.is_low_confidence ? "#8C959F" : "#59636E"}>
            {d.pattern.length > 18 ? d.pattern.slice(0, 17) + "…" : d.pattern}
          </text>
        );
      })}
    </svg>
  );
}

const LISTS: { v: ListSlug; label: string }[] = [
  { v: "neetcode-150", label: "NeetCode 150" },
  { v: "leetcode-practice", label: "Daily Practice" },
  { v: "sql-practice", label: "SQL Practice" },
  { v: "all", label: "All lists" },
];

export default function PatternsPage() {
  const [list, setList] = useState<ListSlug>("neetcode-150");
  const { data: statsData, isLoading, error, refetch } = usePatternStats(list);
  const stats = (statsData ?? []) as PatternStat[];
  const tried = stats.filter((s) => s.total_attempts > 0).sort((a, b) => score(a) - score(b));
  const untried = stats.filter((s) => s.total_attempts === 0);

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
        <div className="grid lg:grid-cols-[minmax(0,440px)_1fr] gap-4 items-start">
          <section className="rounded-lg border border-line bg-white p-4">
            <Radar data={stats} />
          </section>

          <section className="rounded-lg border border-line bg-white overflow-hidden">
            <div
              className="flex items-center px-4 h-10 border-b border-line bg-[#FBFBFC]"
              title="Strength = clean-solve rate × how recent × how much evidence. Grey = fewer than 2 attempts."
            >
              <h2 className="text-[13px] font-semibold">Patterns</h2>
              <span className="ml-auto text-[12px] text-ink-muted">most faded first</span>
            </div>
            {tried.length === 0 ? (
              <EmptyIcon kind="chart" label="No attempts yet" />
            ) : (
              <ul>
                {tried.map((s) => {
                  const v = Math.max(0, Math.min(1, score(s)));
                  return (
                    <li key={s.pattern} className="grid grid-cols-[minmax(0,1fr)_minmax(80px,180px)_44px] sm:grid-cols-[minmax(0,1fr)_200px_44px_90px] items-center gap-3 px-4 py-2.5 border-b border-line/70 last:border-0">
                      <span className={`text-[14px] truncate ${s.is_low_confidence ? "text-ink-muted" : "font-medium"}`}>{s.pattern}</span>
                      <span className="h-2 rounded-full bg-[#EFF1F3] overflow-hidden">
                        <span className="block h-full rounded-full" style={{ width: `${Math.max(3, v * 100)}%`, background: barColor(v, !!s.is_low_confidence) }} />
                      </span>
                      <span className="text-[13px] text-right tabular-nums">{Math.round(v * 100)}%</span>
                      <span className="hidden sm:block text-[12px] text-ink-muted text-right">{s.total_attempts} {s.total_attempts === 1 ? "try" : "tries"}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            {untried.length > 0 && (
              <div className="px-4 py-3 border-t border-line text-[12px] text-ink-muted">
                <span className="font-medium text-ink">Not started</span>{" · "}{untried.map((s) => s.pattern).join(" · ")}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
