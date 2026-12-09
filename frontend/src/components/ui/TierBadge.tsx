export function tierLabel(t: number) {
  const labels = ["T0 — unaided", "T1 — pattern only", "T2 — one hint", "T3 — approach video", "T4 — full solution"];
  return labels[t] ?? `T${t}`;
}
export function tierDesc(t: number) {
  const descs = [
    "Solved from understanding alone",
    "Needed pattern tag only",
    "Needed one hint sentence",
    "Watched approach, implemented alone",
    "Transcribed solution with narration",
  ];
  return descs[t] ?? "";
}

/** Tier pill. `xs` shows just "T2" with the meaning as a tooltip; `sm` shows the label. */
export default function TierBadge({ tier, size="sm" }: { tier: number; size?: "sm" | "xs" }) {
  const cls = `tier-${tier}`;
  if (size === "xs") {
    return (
      <span title={`${tierLabel(tier)}: ${tierDesc(tier)}`} className={`inline-flex items-center justify-center rounded-md border px-1.5 py-[1px] font-semibold mono text-[11px] leading-[18px] min-w-[28px] ${cls}`}>
        T{tier}
      </span>
    );
  }
  return (
    <span title={tierDesc(tier)} className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-medium text-[12px] ${cls}`}>
      {tierLabel(tier)}
    </span>
  );
}
