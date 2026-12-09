/** Clean-redo progress: one dot per clean redo needed, filled when done. */
export default function MasteryDots({ done, required, showLabel = false }: { done: number; required: number; showLabel?: boolean }) {
  const shown = Math.min(done, required);
  const left = Math.max(0, required - done);
  return (
    <span
      className="inline-flex items-center gap-1"
      title={`${shown} of ${required} clean redos (a solve at T0–T1). ${left ? `${left} more to master.` : "Mastered."}`}
    >
      {Array.from({ length: required }, (_, i) => (
        <span key={i} className={`h-2 w-2 rounded-full ${i < shown ? "bg-accent" : "bg-[#D8DEE4]"}`} aria-hidden />
      ))}
      {showLabel && <span className="text-[11px] text-ink-muted ml-1">{left ? `${left} to go` : "mastered"}</span>}
      <span className="sr-only">{shown} of {required} clean redos</span>
    </span>
  );
}
