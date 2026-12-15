"use client";
import { useMemo, useState } from "react";
import { Activity as ActivityIcon, CalendarDays, CalendarCheck, CircleCheck, Layers, Mountain } from "lucide-react";
import type { Activity, Attempt } from "@/lib/api";
import { useActivity } from "@/lib/queries";
import { DayCount, Period, monthRange, periodRange, plural, selectableYears } from "@/lib/activity";
import { dayOf, localDateString, longDate, userTimeZone } from "@/lib/dates";
import Card from "@/components/ui/Card";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import { BoneText } from "@/components/ui/Skeleton";
import ActivityHeatmap, { HeatmapLegend } from "./ActivityHeatmap";
import MonthCalendar from "./MonthCalendar";
import DayAttempts from "./DayAttempts";
import SolvedByDifficulty from "./SolvedByDifficulty";
import TierMix from "./TierMix";

function countsOf(data?: Activity): Map<string, DayCount> {
  return new Map((data?.days ?? []).map((d) => [d.day, { attempts: d.attempts, solved: d.solved }]));
}

/** A count beside its icon; while `value` is unknown the number is a bone. */
function Figure({ icon: Icon, value, label }: { icon: typeof Mountain; value?: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-muted" title={label}>
      <Icon size={14} aria-hidden />
      {value == null
        ? <BoneText className="w-6" />
        : <span className="font-semibold text-ink tabular-nums">{value.toLocaleString()}</span>}
      {label}
    </span>
  );
}

/**
 * The home dashboard's activity: a year of days (past 365 or a calendar year),
 * a month calendar with the picked day's attempts, and what the period's
 * attempts add up to. Picking a day on the year view opens its month.
 * While the numbers load, the same cards are drawn with bones in their place;
 * `attempts` is undefined while the page's attempts are loading.
 */
export default function ActivityPanel({ attempts }: { attempts?: Attempt[] }) {
  const today = localDateString();
  const tz = useMemo(userTimeZone, []);
  const [period, setPeriod] = useState<Period>("past-year");
  const [cursor, setCursor] = useState(() => ({ year: Number(today.slice(0, 4)), month0: Number(today.slice(5, 7)) - 1 }));
  const [selected, setSelected] = useState<string>(today);

  const range = useMemo(() => periodRange(period, today), [period, today]);
  const month = monthRange(cursor.year, cursor.month0);
  const yearQ = useActivity(range.start, range.end, tz);
  const monthQ = useActivity(month.start, month.end, tz);
  const yearCounts = useMemo(() => countsOf(yearQ.data), [yearQ.data]);
  const monthCounts = useMemo(() => countsOf(monthQ.data), [monthQ.data]);
  const dayList = useMemo(
    () => attempts?.filter((a) => a.attempted_at && dayOf(a.attempted_at) === selected),
    [attempts, selected],
  );

  const pickDay = (day: string) => {
    setSelected(day);
    setCursor({ year: Number(day.slice(0, 4)), month0: Number(day.slice(5, 7)) - 1 });
  };
  const shiftMonth = (delta: -1 | 1) =>
    setCursor(({ year, month0 }) => {
      const d = new Date(year, month0 + delta, 1);
      return { year: d.getFullYear(), month0: d.getMonth() };
    });
  const pickPeriod = (value: string) => {
    const next: Period = value === "past-year" ? "past-year" : Number(value);
    setPeriod(next);
    const r = periodRange(next, today);
    pickDay(r.end < today ? r.end : today);
  };

  if (yearQ.error) return <ApiErrorBanner error={(yearQ.error as Error).message} onRetry={() => yearQ.refetch()} />;
  const data = yearQ.data;

  const periodName = period === "past-year" ? "past year" : String(period);
  const periodSelect = (
    <select
      aria-label="Period"
      value={String(period)}
      onChange={(e) => pickPeriod(e.target.value)}
      className="rounded-md border border-line bg-surface px-2 py-1 text-[12px] text-ink focus:outline-none focus:ring-1 focus:ring-accent"
    >
      <option value="past-year">Past year</option>
      {selectableYears(data?.first_day, today).map((y) => (
        <option key={y} value={y}>{y}</option>
      ))}
    </select>
  );

  return (
    <div className="space-y-4">
      <Card title="Activity" icon={ActivityIcon} action={periodSelect} bodyClassName="px-4 pt-3 pb-3">
        <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1.5">
          <Figure icon={Mountain} value={data?.total_attempts} label={data?.total_attempts === 1 ? "ascent" : "ascents"} />
          <Figure icon={CalendarCheck} value={data?.active_days} label={data?.active_days === 1 ? "active day" : "active days"} />
          <Figure icon={CircleCheck} value={data?.solved_attempts} label="solved" />
        </div>
        {/* Drawn empty and pulsing while loading, so the card is already its full size. */}
        <div className={data ? "" : "skeleton-pulse pointer-events-none"} aria-busy={!data}>
          <ActivityHeatmap range={range} counts={yearCounts} today={today} selected={selected} onSelect={pickDay} />
        </div>
        <div className="mt-2 flex justify-end">
          <HeatmapLegend />
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Calendar" icon={CalendarDays} bodyClassName="p-4">
          <MonthCalendar
            year={cursor.year}
            month0={cursor.month0}
            counts={monthCounts}
            today={today}
            selected={selected}
            onSelect={pickDay}
            onShift={shiftMonth}
          />
          {monthQ.data ? (
            <p className="mt-3 text-center text-[12px] text-ink-muted">
              {plural(monthQ.data.total_attempts, "ascent")} · {plural(monthQ.data.active_days, "active day")}
            </p>
          ) : (
            <BoneText className="mx-auto mt-3 w-40 text-[12px]" />
          )}
          <div className="mt-3 border-t border-line pt-2">
            <div className="text-[12px] font-semibold text-ink-muted">{longDate(selected)}</div>
            <DayAttempts attempts={dayList} />
          </div>
        </Card>

        <div className="grid grid-cols-1 gap-4">
          <Card title={<>Solved <span className="font-normal text-ink-muted">· {periodName}</span></>} icon={CircleCheck} bodyClassName="p-4">
            <SolvedByDifficulty total={data?.problems_solved} byDifficulty={data?.solved_by_difficulty} outOf={data?.total_by_difficulty} />
          </Card>
          <Card title={<>Help needed <span className="font-normal text-ink-muted">· {periodName}</span></>} icon={Layers} bodyClassName="p-4">
            <TierMix tiers={data?.tiers} unresolved={data?.unresolved} />
          </Card>
        </div>
      </div>
    </div>
  );
}
