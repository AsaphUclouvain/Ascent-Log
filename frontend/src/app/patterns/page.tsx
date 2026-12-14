"use client";
import { useEffect, useRef, useState } from "react";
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
  const listRef = useRef<HTMLUListElement>(null);
  // True when the map (not the list) picked the active pattern, so only then the list scrolls to it.
  const fromMap = useRef(false);
  const stats = (statsData ?? []) as PatternStat[];
  // Fixed order so the shape stays put between visits.
  const mapData = [...stats].sort((a, b) => a.pattern.localeCompare(b.pattern));
  const rows = [...stats].sort((a, b) => (a.map_level ?? 0) - (b.map_level ?? 0) || a.pattern.localeCompare(b.pattern));

  const activateFromMap = (pattern: string | null) => {
    fromMap.current = true;
    setActive(pattern);
  };

  // A pattern hovered on the map may sit outside the list's visible part: bring its row into view.
  // Only the list scrolls, never the page, and a row already in view does not move.
  useEffect(() => {
    if (!fromMap.current || !active) return;
    fromMap.current = false;
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>(`[data-pattern="${CSS.escape(active)}"]`);
    if (!list || !row) return;
    const top = row.offsetTop;
    const bottom = top + row.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [active]);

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
            <MasteryMap data={mapData} active={active} onActive={activateFromMap} />
            <MasteryLegend className="mt-3" />
          </section>

          {/* The list scrolls inside its card. Side by side (xl), the card is exactly as tall as the
              map card: the list is taken out of the flow so only the map sets the row height.
              Stacked, the card stops at 70% of the screen. A new group remounts the list (key), so it
              starts at the top (docs/DECISIONS.md, 46). */}
          <section className="relative flex flex-col max-h-[min(70vh,640px)] xl:max-h-none xl:self-stretch rounded-lg border border-line bg-white overflow-hidden">
            <div className="flex shrink-0 items-center justify-between px-4 h-10 border-b border-line bg-[#FBFBFC]">
              <h2 className="text-[13px] font-semibold">Patterns</h2>
              <span className="text-[12px] text-ink-muted tabular-nums">{rows.length}</span>
            </div>
            <ul key={group} ref={listRef} className="scroll-thin relative min-h-0 flex-1 overflow-y-auto xl:absolute xl:inset-x-0 xl:top-10 xl:bottom-0">
              {rows.map((s) => {
                const pct = masteryPercent(s);
                const on = s.pattern === active;
                return (
                  <li
                    key={s.pattern}
                    data-pattern={s.pattern}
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
