import { LETTER_A, LETTER_L, MARK_VIEWBOX, PAGES } from "@/components/ui/Logo";

/**
 * A small spinning ring, for busy states inside a button or a field, where
 * the logo loader would be too small to read (decision 60).
 *
 *
 * - Standalone it is orange (the accent colour). Pass `className="text-white"`
 *   (or any text colour) to change it: the ring draws in `currentColor`.
 * - `label` is read by screen readers only; nothing is shown as text.
 */
export default function Spinner({
  size = 16,
  className = "text-accent",
  label = "Loading",
}: {
  size?: number;
  className?: string;
  label?: string;
}) {
  return (
    <span role="status" className={`inline-flex items-center justify-center ${className}`}>
      <span
        aria-hidden
        className="animate-spin rounded-full border-2 border-current border-t-transparent"
        style={{ width: size, height: size, borderWidth: Math.max(1.5, size / 8) }}
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** How strong each page is, from the A side to the L side. */
const PAGE_OPACITY = [0.45, 0.62, 0.8, 1];

/**
 * The page-wave loader: the A and L logo with its pages swinging from the A
 * to the L in turn, tucked behind the letters. `size` is the width; the
 * letters draw in the ink colour and the pages in the accent.
 */
export function LogoLoader({ size = 40, label = "Loading", className = "" }: { size?: number; label?: string; className?: string }) {
  return (
    <span role="status" className={`inline-flex ${className}`}>
      <svg width={size} height={size * 0.88} viewBox={MARK_VIEWBOX} className="al-loader text-ink" aria-hidden>
        <g className="text-accent">
          {PAGES.map((d, i) => (
            <path
              key={d}
              d={d}
              className="al-page"
              style={{ animationDelay: `${i * 0.12}s` }}
              stroke="currentColor"
              strokeOpacity={PAGE_OPACITY[i]}
              strokeWidth={3.2}
              strokeLinecap="round"
              fill="none"
            />
          ))}
        </g>
        <path d={LETTER_A} fill="currentColor" fillRule="evenodd" />
        <path d={LETTER_L} fill="currentColor" />
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** The logo loader centred in a block, for whole-page or whole-section loading. */
export function CenteredSpinner({ label = "Loading", size = 32, className = "" }: { label?: string; size?: number; className?: string }) {
  return (
    <div className={`flex items-center justify-center ${className}`}>
      <LogoLoader size={size} label={label} />
    </div>
  );
}

/** Button content while an action runs: a spinner beside the action's name. */
export function ButtonBusy({ text }: { text: string }) {
  return (
    <span className="inline-flex items-center justify-center gap-2">
      <Spinner size={14} className="text-current" label={text} />
      <span aria-hidden>{text}</span>
    </span>
  );
}
