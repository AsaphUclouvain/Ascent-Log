"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { DayCount, DayRange, LEVEL_FILL, activityLevel, heatmapWeeks, plural } from "@/lib/activity";
import { fromIsoDay, longDate } from "@/lib/dates";

const GAP = 3;
const MIN_STEP = 14; // cell + gap; below this the heatmap scrolls sideways
const MAX_STEP = 22;
const LABEL_W = 28; // weekday label column, kept outside the scroller so it stays visible
const TOP = 18; // month labels
const WEEKDAY_LABELS: [number, string][] = [[0, "Mon"], [2, "Wed"], [4, "Fri"]];

export function dayTitle(day: string, count?: DayCount): string {
  if (!count || count.attempts === 0) return `${longDate(day)} · no ascents`;
  return `${longDate(day)} · ${plural(count.attempts, "ascent")}, ${count.solved} solved`;
}

/**
 * A year of days as LeetCode-style squares, one column per week (Monday on top),
 * shaded by how many attempts were logged. Scrolls sideways on narrow screens,
 * starting at the most recent week.
 */
export default function ActivityHeatmap({
  range,
  counts,
  today,
  selected,
  onSelect,
}: {
  range: DayRange;
  counts: Map<string, DayCount>;
  today: string;
  selected: string | null;
  onSelect: (day: string) => void;
}) {
  const weeks = useMemo(() => heatmapWeeks(range), [range]);
  const scroller = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);

  // Cells grow to fill wide screens and stop at MIN_STEP on narrow ones.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const step = Math.max(MIN_STEP, Math.min(MAX_STEP, Math.floor((boxWidth - 2) / weeks.length)));
  const cell = step - GAP;

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [range.start, range.end, step]);

  // A month label over the first column holding that month's 1st, skipped when
  // it would crowd the previous label.
  const monthLabels = useMemo(() => {
    const labels: { x: number; text: string }[] = [];
    let lastCol = -10;
    weeks.forEach((week, col) => {
      const first = week.find((d) => d && (d.endsWith("-01") || d === range.start));
      if (!first || col - lastCol < 3) return;
      labels.push({ x: col * step + 1, text: fromIsoDay(first).toLocaleDateString(undefined, { month: "short" }) });
      lastCol = col;
    });
    return labels;
  }, [weeks, range.start, step]);

  const width = weeks.length * step + 2; // room for the selected outline
  const height = TOP + 7 * step;

  return (
    <div className="flex">
      <svg width={LABEL_W} height={height} className="block shrink-0" aria-hidden>
        {WEEKDAY_LABELS.map(([row, text]) => (
          <text key={text} x={0} y={TOP + row * step + cell / 2 + 4} fontSize={10} fill="#59636E">{text}</text>
        ))}
      </svg>
      <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain pb-1">
        <svg width={width} height={height} className="block" role="img" aria-label="Ascents per day">
          {monthLabels.map((m) => (
            <text key={m.x} x={m.x} y={11} fontSize={10} fill="#59636E">{m.text}</text>
          ))}
          {weeks.map((week, col) =>
            week.map((day, row) => {
              if (!day || day > today) return null;
              const count = counts.get(day);
              const isSelected = day === selected;
              return (
                <rect
                  key={day}
                  x={col * step + 1}
                  y={TOP + row * step}
                  width={cell}
                  height={cell}
                  rx={step > 16 ? 3 : 2}
                  fill={LEVEL_FILL[activityLevel(count?.attempts ?? 0)]}
                  stroke={isSelected ? "#1F2328" : day === today ? "#E8590C" : "none"}
                  strokeWidth={isSelected ? 1.5 : 1}
                  className="cursor-pointer"
                  onClick={() => onSelect(day)}
                >
                  <title>{dayTitle(day, count)}</title>
                </rect>
              );
            })
          )}
        </svg>
      </div>
    </div>
  );
}

/** "Less ■■■■■ More" key for the shades. */
export function HeatmapLegend() {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
      Less
      {LEVEL_FILL.map((fill) => (
        <span key={fill} className="inline-block h-[10px] w-[10px] rounded-[2px]" style={{ background: fill }} />
      ))}
      More
    </span>
  );
}
