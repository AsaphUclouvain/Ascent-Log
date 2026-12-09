export function AllClearState() {
  return (
    <div className="rounded-xl border border-dashed border-line bg-paper py-12 text-center animate-scale-in">
      <div className="mono text-sm text-ink-muted">All clear. Queue is empty — log a session to generate revisits.</div>
      <div className="mono text-xs text-ink-muted mt-2">
        Tier 0–1 → 14d (strong 21d / weak 7d) · Tier 2 → 7d (strong 10d / weak 4d) · Tier 3–4 → 3d + 10d (strong 3d+14d / weak 2d+7d / unresolved 2d+7d)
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