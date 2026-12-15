"use client";
import { useEffect, useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { PatternStat } from "@/lib/api";
import { Bone } from "@/components/ui/Skeleton";

/**
 * The mastery map: six fixed rings, one axis per pattern.
 * The backend sends each pattern's rings and its level (0..6); this only draws.
 * Rings are 5, 10, 20, 40, 80 and 100% of min(problems, cap); see
 * backend/app/services/mastery_map.py for the rules. The rings are drawn
 * but never labelled: the user sees a shape, a percentage per pattern and,
 * on hover, the pattern's average weight (docs/DECISIONS.md, 26 to 29).
 */

export const GREEN = "var(--success)";
export const ORANGE = "var(--accent)";
export const GREY = "var(--line-strong)";

export function ringCount(s: PatternStat) {
  return s.ring_count || 6;
}

/** Mastered problems the last passed ring needed (passed rings stay passed). */
function lockedMastered(s: PatternStat) {
  const passed = s.ring_index ?? 0;
  return Math.max(0, ...(s.rings ?? []).filter((r) => r.index <= passed).map((r) => r.problems));
}

/**
 * The one progress number: mastered problems as a share of the pattern's
 * (capped) count, rounded down, never below the last passed ring.
 * Only a pattern on the outer ring shows 100.
 */
export function masteryPercent(s: PatternStat): number {
  if (s.at_ceiling) return 100;
  const count = s.map_count ?? 0;
  if (!count) return 0;
  const mastered = Math.max(s.mastered_count ?? 0, lockedMastered(s));
  return Math.min(99, Math.floor((mastered * 100) / count));
}

/** What the hover shows: the average of best weights, untried problems as 0. */
export function averageWeight(s: PatternStat): number {
  return Math.round(Math.max(0, Math.min(100, s.avg_peak_weight ?? 0)));
}

export function dotColor(s: PatternStat) {
  if (s.at_ceiling) return GREEN;
  if (!s.map_level) return GREY;
  return ORANGE;
}

/**
 * The map while its data loads: the zoom bar's place and the drawing box at
 * the map's starting size, with the rings as faint outlines, so the card is
 * already the loaded map's height.
 */
export function MasteryMapBones() {
  const w = SIZE + PAD_X * 2;
  const h = SIZE + PAD_Y * 2;
  const c = SIZE / 2;
  return (
    <div className="relative min-w-0 max-w-full" aria-hidden>
      <Bone className="absolute left-0 top-0 h-[38px] w-[170px] rounded-lg" />
      <div className="overflow-hidden pt-12">
        <svg viewBox={`${-PAD_X} ${-PAD_Y} ${w} ${h}`} style={{ width: "100%", minWidth: MIN_WIDTH }} className="block mx-auto skeleton-pulse">
          {[1, 0.8, 0.6, 0.4, 0.2].map((f) => (
            <circle key={f} cx={c} cy={c} r={RADIUS * f} fill="none" stroke="var(--track)" strokeWidth={1.5} />
          ))}
          <circle cx={c} cy={c} r={RADIUS * 0.35} fill="var(--track)" />
        </svg>
      </div>
    </div>
  );
}

/** The colour key, the only legend the map has. */
export function MasteryLegend({ className = "" }: { className?: string }) {
  const items = [
    { color: GREY, label: "Not started" },
    { color: ORANGE, label: "In progress" },
    { color: GREEN, label: "Mastered" },
  ];
  return (
    <ul className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-muted ${className}`}>
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: i.color }} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function ZoomButton({ label, onClick, disabled, children, wide }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode; wide?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`h-10 ${wide ? "px-3 gap-1.5" : "w-10"} inline-flex items-center justify-center text-[14px] font-medium text-ink hover:bg-paper active:bg-line/60 disabled:text-ink-muted disabled:opacity-50 disabled:hover:bg-transparent`}
    >
      {children}
    </button>
  );
}

// The map's drawing box, in map units: the rings, and room for the labels.
const SIZE = 560;
const RADIUS = 230;
const PAD_X = 150; // room for the labels left and right
const PAD_Y = 70; // and above and below
const MIN_WIDTH = 520; // px at zoom 1

const ZOOMS = [0.75, 1, 1.25, 1.5, 2];
const START_ZOOM = 1;
const LINE = 18; // label line height, in map units
const LABEL_GAP = 34; // space between the outer ring and the labels, in map units

/** Long pattern names break at the space nearest the middle, so they never get cut off. */
function splitName(name: string): string[] {
  if (name.length <= 14 || !name.includes(" ")) return [name];
  const mid = name.length / 2;
  let best = -1;
  for (let i = 0; i < name.length; i++) {
    if (name[i] === " " && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  }
  return [name.slice(0, best), name.slice(best + 1)];
}

type Tip = { x: number; y: number };

export default function MasteryMap({
  data,
  active,
  onActive,
}: {
  data: PatternStat[];
  active: string | null;
  onActive: (pattern: string | null) => void;
}) {
  const startIdx = ZOOMS.indexOf(START_ZOOM);
  const [zoomIdx, setZoomIdx] = useState(startIdx);
  const zoom = ZOOMS[zoomIdx];
  const wrapRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dotRefs = useRef<Record<string, SVGCircleElement | null>>({});
  // where the pointer is, inside the map box; null when it is not over the map
  const [pointer, setPointer] = useState<Tip | null>(null);
  const [dotTip, setDotTip] = useState<Tip | null>(null);

  const size = SIZE;
  const c = size / 2;
  const R = RADIUS;
  const padX = PAD_X;
  const padY = PAD_Y;
  const N = Math.max(1, data.length);
  const rings = ringCount(data[0] ?? ({} as PatternStat));
  const angle = (i: number) => (Math.PI * 2 * i) / N - Math.PI / 2;
  const polar = (i: number, r: number) => [c + r * Math.cos(angle(i)), c + r * Math.sin(angle(i))] as const;
  const at = (i: number, level: number) => polar(i, (R * Math.max(0, Math.min(rings, level))) / rings);
  const points = data.map((d, i) => at(i, d.map_level ?? 0));
  const activeStat = data.find((d) => d.pattern === active) ?? null;

  // With no pointer on the map (a list row hovered, or keyboard focus), the tip sits on the pattern's dot.
  useEffect(() => {
    if (!active || pointer) return setDotTip(null);
    const dot = dotRefs.current[active];
    const wrap = wrapRef.current;
    if (!dot || !wrap) return setDotTip(null);
    const d = dot.getBoundingClientRect();
    const w = wrap.getBoundingClientRect();
    setDotTip({ x: d.left + d.width / 2 - w.left, y: d.top + d.height / 2 - w.top });
  }, [active, pointer, zoom]);

  const track = (e: React.PointerEvent) => {
    const w = wrapRef.current?.getBoundingClientRect();
    if (w) setPointer({ x: e.clientX - w.left, y: e.clientY - w.top });
  };

  const reset = () => {
    setZoomIdx(startIdx);
    scrollRef.current?.scrollTo({ left: 0, top: 0 });
  };

  // Each pattern owns the wedge around its axis, so hovering anywhere on the graph picks one.
  const wedge = (i: number) => {
    const half = Math.PI / N;
    const r = R + LABEL_GAP + 20;
    const a0 = angle(i) - half;
    const a1 = angle(i) + half;
    if (N === 1) return `M ${c - r} ${c} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`;
    return `M ${c} ${c} L ${c + r * Math.cos(a0)} ${c + r * Math.sin(a0)} A ${r} ${r} 0 0 1 ${c + r * Math.cos(a1)} ${c + r * Math.sin(a1)} Z`;
  };

  const tip = pointer ?? dotTip;

  return (
    <div ref={wrapRef} className="relative min-w-0 max-w-full">
      <div className="absolute left-0 top-0 z-10 flex items-center rounded-lg border border-line-strong bg-surface shadow-sm divide-x divide-line overflow-hidden">
        <ZoomButton label="Zoom out" onClick={() => setZoomIdx((z) => Math.max(0, z - 1))} disabled={zoomIdx === 0}>
          <Minus size={18} strokeWidth={2.25} />
        </ZoomButton>
        <ZoomButton label="Reset to the starting size" onClick={reset} disabled={zoomIdx === startIdx} wide>
          <RotateCcw size={15} strokeWidth={2.25} />
          <span>Reset</span>
        </ZoomButton>
        <ZoomButton label="Zoom in" onClick={() => setZoomIdx((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoomIdx === ZOOMS.length - 1}>
          <Plus size={18} strokeWidth={2.25} />
        </ZoomButton>
      </div>

      <div ref={scrollRef} className="overflow-auto overscroll-contain pt-12" style={{ maxHeight: zoom > 1 ? 780 : undefined }}>
        <svg
          viewBox={`${-padX} ${-padY} ${size + padX * 2} ${size + padY * 2}`}
          style={{ width: `${zoom * 100}%`, minWidth: zoom * MIN_WIDTH }}
          className="block mx-auto"
          role="img"
          aria-label="Mastery map"
          onPointerMove={track}
          onPointerLeave={() => {
            setPointer(null);
            onActive(null);
          }}
        >
          {Array.from({ length: rings }, (_, k) => k + 1).map((k) => (
            <circle key={k} cx={c} cy={c} r={(R * k) / rings} fill="none" stroke={k === rings ? "var(--line-strong)" : "var(--line)"} strokeWidth={k === rings ? 1.5 : 1} />
          ))}
          {data.map((d, i) => {
            const [x, y] = at(i, rings);
            return <line key={d.pattern} x1={c} y1={c} x2={x} y2={y} stroke={d.pattern === active ? "var(--line-strong)" : "var(--track)"} />;
          })}
          {data.length > 2 && (
            <polygon points={points.map((p) => p.join(",")).join(" ")} fill="rgb(var(--c-accent) / 0.13)" stroke={ORANGE} strokeWidth={2} strokeLinejoin="round" />
          )}
          {/* invisible hover wedges, under the dots so the dots stay focusable */}
          {data.map((d, i) => (
            <path key={d.pattern} d={wedge(i)} fill="transparent" onPointerEnter={() => onActive(d.pattern)} />
          ))}
          {data.map((d, i) => {
            const [x, y] = points[i];
            const on = d.pattern === active;
            return (
              <g
                key={d.pattern}
                tabIndex={0}
                role="button"
                aria-label={`${d.pattern}: ${masteryPercent(d)}% progress, average weight ${averageWeight(d)}%`}
                onPointerEnter={() => onActive(d.pattern)}
                onFocus={() => onActive(d.pattern)}
                onBlur={() => onActive(null)}
                className="cursor-default outline-none"
              >
                <circle cx={x} cy={y} r={14} fill="transparent" />
                <circle
                  ref={(el) => {
                    dotRefs.current[d.pattern] = el;
                  }}
                  cx={x}
                  cy={y}
                  r={on ? 6 : 4}
                  fill={dotColor(d)}
                  stroke="var(--surface)"
                  strokeWidth={on ? 2 : 1}
                />
              </g>
            );
          })}
          {data.map((d, i) => {
            const a = angle(i);
            const cos = Math.cos(a);
            const sin = Math.sin(a);
            const [x, y] = polar(i, R + LABEL_GAP);
            const anchor = Math.abs(cos) < 0.25 ? "middle" : cos > 0 ? "start" : "end";
            // Names only: each pattern's percentage sits at the end of its bar in the list.
            const lines = splitName(d.pattern);
            // top labels grow upward, bottom ones downward, side ones stay centred
            const shift = sin < -0.4 ? -(lines.length - 1) : sin > 0.4 ? 0 : -(lines.length - 1) / 2;
            const on = d.pattern === active;
            const nameFill = d.at_ceiling ? GREEN : on ? "var(--ink)" : d.map_level ? "var(--ink-muted)" : "var(--ink-faint)";
            return (
              <text
                key={d.pattern}
                x={x}
                y={y + shift * LINE}
                textAnchor={anchor}
                dominantBaseline="middle"
                onPointerEnter={() => onActive(d.pattern)}
                className="select-none"
              >
                {lines.map((t, j) => (
                  <tspan key={j} x={x} dy={j === 0 ? 0 : LINE} fontSize={15} fontWeight={on ? 600 : 500} fill={nameFill}>
                    {t}
                  </tspan>
                ))}
              </text>
            );
          })}
        </svg>
      </div>

      {/* the hover tip: only the pattern's average weight, right where the pointer is */}
      {activeStat && tip && (
        <div
          role="status"
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-md bg-ink px-2.5 py-1.5 text-on-ink shadow-lg whitespace-nowrap"
          style={{ left: tip.x, top: tip.y - 14 }}
        >
          <span className="text-[11px] text-on-ink/70">Avg weight </span>
          <span className="text-[15px] font-semibold tabular-nums">{averageWeight(activeStat)}%</span>
        </div>
      )}
    </div>
  );
}
