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

export default function TierBadge({ tier, size="sm" }: { tier: number; size?: "sm" | "xs" }) {
  const cls = `tier-${tier}`;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium mono text-[11px] tracking-wide ${cls} ${size==="xs" ? "text-[10px] px-2 py-0.5" : ""} animate-scale-in`} style={{animationDuration: '300ms'}}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
      {tierLabel(tier)}
    </span>
  );
}
