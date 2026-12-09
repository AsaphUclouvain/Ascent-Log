"use client";
import { useState } from "react";
import { PatternStat } from "@/lib/api";

/**
 * The mastery map: six fixed rings, one axis per pattern.
 * The backend sends each pattern's rings and its level (0..6); this only draws.
 * Rings are 5, 10, 20, 40, 80 and 100% of min(problems, cap); see
 * backend/app/services/mastery_map.py for the rules.
 */

export const RING_LABELS = ["5%", "10%", "20%", "40%", "80%", "100%"];
const GREEN = "#2DA44E";
const ORANGE = "#E8590C";
const GREY = "#C4CCD4";

export function ringCount(s: PatternStat) {
  return s.ring_count || 6;
}

/** Mastered problems the last passed ring needed. */
function baseNeed(s: PatternStat) {
  const passed = s.ring_index ?? 0;
  return Math.max(0, ...(s.rings ?? []).filter((r) => r.index <= passed).map((r) => r.problems));
}

/** "Ring 2 → 3 · 2 of 5", "Outer ring reached", or "First ring · 0 of 5". */
export function ringProgress(s: PatternStat): string {
  if (s.at_ceiling) return "Outer ring reached";
  const next = s.next_ring;
  if (!next) return "No problems in this list";
  const base = baseNeed(s);
  const done = Math.max(0, Math.min((s.mastered_count ?? 0) - base, next.problems - base));
  const from = s.ring_index ? `Ring ${s.ring_index} → ${next.index}` : `Toward ring ${next.index}`;
  return `${from} · ${done} of ${next.problems - base}`;
}

export function dotColor(s: PatternStat) {
  if (s.at_ceiling) return GREEN;
  if (!s.map_level) return GREY;
  return ORANGE;
}

function ZoomButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="h-7 w-7 grid place-items-center text-[15px] text-ink-muted hover:text-ink hover:bg-paper disabled:opacity-40 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

const ZOOMS = [0.75, 1, 1.25, 1.5, 2];

export default function MasteryMap({
  data,
  active,
  onActive,
}: {
  data: PatternStat[];
  active: string | null;
  onActive: (pattern: string | null) => void;
}) {
  const [zoomIdx, setZoomIdx] = useState(1);
  const zoom = ZOOMS[zoomIdx];

  const size = 560;
  const pad = 120; // room for the labels
  const c = size / 2;
  const R = 230;
  const N = Math.max(1, data.length);
  const rings = ringCount(data[0] ?? ({} as PatternStat));
  const angle = (i: number) => (Math.PI * 2 * i) / N - Math.PI / 2;
  const at = (i: number, level: number) => {
    const r = (R * Math.max(0, Math.min(rings, level))) / rings;
    return [c + r * Math.cos(angle(i)), c + r * Math.sin(angle(i))] as const;
  };
  const labelAngle = angle(0) + Math.PI / N;
  const points = data.map((d, i) => at(i, d.map_level ?? 0));
  const activeStat = data.find((d) => d.pattern === active) ?? null;

  return (
    <div className="relative">
      <div className="absolute left-0 top-0 z-10 flex items-center rounded-md border border-line bg-white divide-x divide-line overflow-hidden">
        <ZoomButton label="Zoom out" onClick={() => setZoomIdx((z) => Math.max(0, z - 1))} disabled={zoomIdx === 0}>−</ZoomButton>
        <ZoomButton label="Reset zoom" onClick={() => setZoomIdx(1)} disabled={zoomIdx === 1}>
          <span className="text-[11px] tabular-nums">{Math.round(zoom * 100)}%</span>
        </ZoomButton>
        <ZoomButton label="Zoom in" onClick={() => setZoomIdx((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoomIdx === ZOOMS.length - 1}>+</ZoomButton>
      </div>

      <div className="overflow-auto pt-9" style={{ maxHeight: zoom > 1 ? 760 : undefined }}>
        <svg
          viewBox={`${-pad} -24 ${size + pad * 2} ${size + 48}`}
          style={{ width: `${zoom * 100}%`, minWidth: zoom * 520 }}
          className="block mx-auto"
          role="img"
          aria-label="Mastery map"
          onMouseLeave={() => onActive(null)}
        >
          {Array.from({ length: rings }, (_, k) => k + 1).map((k) => (
            <g key={k}>
              <circle cx={c} cy={c} r={(R * k) / rings} fill="none" stroke={k === rings ? "#D0D7DE" : "#E5E7EB"} strokeWidth={k === rings ? 1.5 : 1} />
              {/* ring labels sit between the first two axes, clear of the pattern names */}
              <text
                x={c + ((R * k) / rings - 3) * Math.cos(labelAngle)}
                y={c + ((R * k) / rings - 3) * Math.sin(labelAngle)}
                fontSize={10}
                fill="#8C959F"
                textAnchor="end"
              >
                {RING_LABELS[k - 1] ?? k}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const [x, y] = at(i, rings);
            return <line key={d.pattern} x1={c} y1={c} x2={x} y2={y} stroke={d.pattern === active ? "#D0D7DE" : "#EEF0F2"} />;
          })}
          {/* the rings each pattern actually has (skipped ones get no tick) */}
          {data.map((d, i) =>
            (d.rings ?? []).map((r) => {
              const [x, y] = at(i, r.index);
              return <circle key={`${d.pattern}-${r.index}`} cx={x} cy={y} r={1.6} fill="#C4CCD4" />;
            })
          )}
          {data.length > 2 && (
            <polygon points={points.map((p) => p.join(",")).join(" ")} fill="rgba(232,89,12,0.13)" stroke={ORANGE} strokeWidth={2} strokeLinejoin="round" />
          )}
          {data.map((d, i) => {
            const [x, y] = points[i];
            const on = d.pattern === active;
            return (
              <g
                key={d.pattern}
                tabIndex={0}
                role="button"
                aria-label={`${d.pattern}: ${ringProgress(d)}`}
                onMouseEnter={() => onActive(d.pattern)}
                onFocus={() => onActive(d.pattern)}
                onBlur={() => onActive(null)}
                className="cursor-default outline-none"
              >
                <circle cx={x} cy={y} r={14} fill="transparent" />
                <circle cx={x} cy={y} r={on ? 6 : 4} fill={dotColor(d)} stroke="#fff" strokeWidth={on ? 2 : 1} />
              </g>
            );
          })}
          {data.map((d, i) => {
            const a = angle(i);
            const [x, y] = at(i, rings + 0.35);
            const anchor = Math.abs(Math.cos(a)) < 0.2 ? "middle" : Math.cos(a) > 0 ? "start" : "end";
            const on = d.pattern === active;
            return (
              <text
                key={d.pattern}
                x={x}
                y={y}
                textAnchor={anchor}
                dominantBaseline="middle"
                fontSize={15}
                fontWeight={on ? 600 : 400}
                fill={d.at_ceiling ? GREEN : on ? "#1F2328" : d.map_level ? "#59636E" : "#8C959F"}
                onMouseEnter={() => onActive(d.pattern)}
              >
                {d.pattern.length > 22 ? d.pattern.slice(0, 21) + "…" : d.pattern}
              </text>
            );
          })}
        </svg>
      </div>

      {/* hover details: a fixed strip under the map, so nothing covers the labels */}
      <div className="mt-2 min-h-[72px] rounded-md border border-line bg-[#FBFBFC] px-3 py-2.5" role="status" aria-live="polite">
        {activeStat ? (
          <div className="flex flex-wrap items-start gap-x-6 gap-y-1">
            <div className="min-w-[180px]">
              <div className="text-[14px] font-semibold">{activeStat.pattern}</div>
              <div className="text-[13px]">{ringProgress(activeStat)}</div>
              <div className="text-[12px] text-ink-muted">
                {activeStat.mastered_count ?? 0} of {activeStat.map_count ?? 0} mastered
                {(activeStat.problem_count ?? 0) > (activeStat.map_count ?? 0) ? ` (capped from ${activeStat.problem_count})` : ""}
              </div>
            </div>
            <div className="flex-1 min-w-[200px]">
              <div className="text-[12px] text-ink-muted">
                Raw mastery{" "}
                <span className="text-[15px] font-semibold text-ink tabular-nums">{Math.round(activeStat.avg_peak_weight ?? 0)}</span>
                <span className="text-[12px]"> / 100</span>
              </div>
              <p className="text-[11px] leading-snug text-ink-muted">
                The average of your best weight on each of the {activeStat.problem_count ?? 0} problems, untried ones as 0. It does not move the curve.
              </p>
            </div>
          </div>
        ) : (
          <p className="text-[12px] text-ink-muted py-2">Hover or tab to a pattern to see its rings and raw mastery.</p>
        )}
      </div>
    </div>
  );
}
