import { MASTERY_THRESHOLD } from "@/lib/mastery";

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
  /** From the server when known: a high weight alone is not mastery (the latest solve must be good). */
  mastered?: boolean;
  showLabel?: boolean;
  wide?: boolean;
}) {
  const w = Math.max(0, Math.min(100, weight));
  const isMastered = mastered ?? w >= threshold;
  const title = isMastered
    ? `Mastery ${Math.round(w)} of 100: mastered.`
    : `Mastery ${Math.round(w)} of 100. Mastered at ${threshold} with a solve that needed no video or full solution.`;
  return (
    <span className="inline-flex items-center gap-2" title={title}>
      <span className={`relative inline-block h-1.5 ${wide ? "w-40" : "w-14"} rounded-full bg-line-strong overflow-hidden`} aria-hidden>
        <span className={`absolute inset-y-0 left-0 rounded-full ${isMastered ? "bg-accent" : "bg-accent/55"}`} style={{ width: `${w}%` }} />
        <span className="absolute inset-y-0 w-px bg-ink-muted/60" style={{ left: `${threshold}%` }} />
      </span>
      {showLabel && (
        <span className="text-[11px] text-ink-muted tabular-nums">{isMastered ? "mastered" : `${Math.round(w)} / ${threshold}`}</span>
      )}
      <span className="sr-only">{title}</span>
    </span>
  );
}
