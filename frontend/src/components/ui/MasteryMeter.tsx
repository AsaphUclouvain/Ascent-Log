import { MASTERY_THRESHOLD, WEIGHT_SCALE, clampWeight, weightLabel } from "@/lib/mastery";

/** A problem's mastery weight (0–100) as a small bar, with a tick at the mastery line. */
export default function MasteryMeter({
  weight,
  threshold = MASTERY_THRESHOLD,
  mastered,
  showLabel = false,
  wide = false,
}: {
  weight: number;
  threshold?: number;
  /** From the server. A high weight alone is not mastery (the latest solve must be good), so unknown reads as not mastered. */
  mastered?: boolean | null;
  showLabel?: boolean;
  wide?: boolean;
}) {
  const w = clampWeight(weight);
  const isMastered = mastered ?? false;
  const title = isMastered
    ? `Mastery ${Math.round(w)} of ${WEIGHT_SCALE}: mastered.`
    : `Mastery ${Math.round(w)} of ${WEIGHT_SCALE}. Mastered at ${threshold} with a solve that needed no video or full solution.`;
  return (
    <span className="inline-flex items-center gap-2" title={title}>
      <span className={`relative inline-block h-1.5 ${wide ? "w-40" : "w-14"} rounded-full bg-line-strong overflow-hidden`} aria-hidden>
        <span className={`absolute inset-y-0 left-0 rounded-full ${isMastered ? "bg-accent" : "bg-accent/55"}`} style={{ width: `${w}%` }} />
        <span className="absolute inset-y-0 w-px bg-ink-muted/60" style={{ left: `${threshold}%` }} />
      </span>
      {showLabel && (
        <span className="text-[11px] text-ink-muted tabular-nums">{weightLabel(w, isMastered)}</span>
      )}
      <span className="sr-only">{title}</span>
    </span>
  );
}
