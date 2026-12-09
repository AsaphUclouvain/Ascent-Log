export function QueueHeader() {
  return (
    <div className="animate-fade-in-up">
      <div className="mono text-[11px] tracking-[0.18em] uppercase text-ink-muted">Redo queue — review schedule, not punishment</div>
      <h1 className="text-[26px] font-serif font-semibold leading-none mt-1">Ready to revisit</h1>
      <p className="text-sm text-ink-muted mt-2 max-w-[70ch]">
        Spaced by tier, shaped by confidence. Successful reviews push out, weak or unresolved return sooner. Missed days simply shift forward — no streak, no debt.
      </p>
    </div>
  );
}