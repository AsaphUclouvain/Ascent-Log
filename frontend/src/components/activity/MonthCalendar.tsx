"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayCount, LEVEL_FILL, activityLevel, monthGrid } from "@/lib/activity";
import { dayTitle } from "./ActivityHeatmap";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** One month as a calendar; each day is shaded like the heatmap and can be picked. */
export default function MonthCalendar({
  year,
  month0,
  counts,
  today,
  selected,
  onSelect,
  onShift,
}: {
  year: number;
  month0: number;
  counts: Map<string, DayCount>;
  today: string;
  selected: string | null;
  onSelect: (day: string) => void;
  /** -1 for the month before, +1 for the month after. */
  onShift: (delta: -1 | 1) => void;
}) {
  const cells = monthGrid(year, month0);
  const label = new Date(year, month0, 1, 12).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const isCurrentMonth = today.startsWith(`${year}-${String(month0 + 1).padStart(2, "0")}`);

  return (
    <div>
      <div className="mx-auto mb-2 flex max-w-[360px] items-center justify-between">
        <button type="button" onClick={() => onShift(-1)} aria-label="Previous month" className="grid h-7 w-7 place-items-center rounded-md text-ink-muted hover:bg-paper hover:text-ink">
          <ChevronLeft size={16} />
        </button>
        <span className="text-[13px] font-semibold">{label}</span>
        <button type="button" onClick={() => onShift(1)} disabled={isCurrentMonth} aria-label="Next month" className="grid h-7 w-7 place-items-center rounded-md text-ink-muted hover:bg-paper hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent">
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="mx-auto grid max-w-[360px] grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="text-[10px] text-ink-muted pb-0.5">{d}</span>
        ))}
        {cells.map((day, i) => {
          if (!day) return <span key={`pad-${i}`} />;
          const count = counts.get(day);
          const level = activityLevel(count?.attempts ?? 0);
          const future = day > today;
          return (
            <button
              key={day}
              type="button"
              disabled={future}
              title={dayTitle(day, count)}
              onClick={() => onSelect(day)}
              className={`h-9 rounded-md text-[12px] tabular-nums transition
                ${future ? "text-ink-muted/40" : "hover:ring-1 hover:ring-line-strong"}
                ${day === selected ? "ring-2 ring-ink" : day === today ? "ring-1 ring-accent" : ""}
                ${level >= 3 ? "text-white font-semibold" : level > 0 ? "text-ink font-medium" : "text-ink-muted"}`}
              style={{ background: future ? "transparent" : LEVEL_FILL[level] }}
            >
              {Number(day.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}
