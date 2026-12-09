export function AllClearState() {
  return (
    <div className="rounded-xl border border-dashed border-line bg-paper py-12 text-center animate-scale-in">
      <div className="mono text-sm text-ink-muted">All clear. Queue is empty — log a session to generate revisits.</div>
      <div className="mono text-xs text-ink-muted mt-2">
        Tier 0–1 → redo in 14d, mastered after 1 clean redo · Tier 2 → 7d, 2 clean redos · Tier 3–4 or unresolved → 3d then 10d, 3 clean redos. A clean redo is a solve at Tier 0–1.
      </div>
    </div>
  );
}

export function SchedulingPrincipleNote() {
  return (
    <div className="rounded-xl border border-line-strong bg-[#F7F3EA] p-4 mono text-xs leading-relaxed text-ink-muted animate-fade-in">
      Scheduling principle: missed days <b className="text-ink">shift forward</b>, never reset progress or break a streak. There are no streaks
      here — only spaced repetition by need.
      <span className="hidden sm:inline"> Snoozing is intentional (reason required, tier-capped) and auditable via snoozed_count and reason trail.</span>
    </div>
  );
}