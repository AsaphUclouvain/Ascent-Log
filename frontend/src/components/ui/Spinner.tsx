/**
 * A small spinning ring, used wherever something is loading or being saved.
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

/** A spinner centred in a block, for whole-page or whole-section loading. */
export function CenteredSpinner({ label = "Loading", size = 22, className = "" }: { label?: string; size?: number; className?: string }) {
  return (
    <div className={`flex items-center justify-center ${className}`}>
      <Spinner size={size} label={label} />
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
