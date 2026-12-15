import { tierLabel } from "@/components/ui/TierBadge";
import { BoneText } from "@/components/ui/Skeleton";

const UNRESOLVED_HEX = "var(--line-strong)";

const NO_TIERS = [0, 0, 0, 0, 0];

/**
 * How much help the period's attempts needed: one stacked bar, T0 to T4, then
 * unresolved. Without data (loading) the legend stays and the numbers are bones.
 */
export default function TierMix({ tiers = NO_TIERS, unresolved }: { tiers?: number[]; unresolved?: number }) {
  const loading = unresolved == null;
  const parts = [
    ...tiers.map((n, t) => ({ key: `T${t}`, n, color: `var(--tier-${t})`, title: tierLabel(t) })),
    { key: "–", n: unresolved ?? 0, color: UNRESOLVED_HEX, title: "Unresolved or gave up" },
  ];
  const total = parts.reduce((s, p) => s + p.n, 0);
  const unaided = total ? Math.round(((tiers[0] ?? 0) / total) * 100) : 0;

  return (
    <div>
      <div className="flex items-baseline gap-1.5">
        {loading
          ? <BoneText className="w-[2em] text-[28px] font-bold leading-none" />
          : <span className="text-[28px] font-bold leading-none tabular-nums">{unaided}%</span>}
        <span className="text-[12px] text-ink-muted">unaided</span>
      </div>
      <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-track" aria-hidden>
        {total > 0 && parts.map((p) => p.n > 0 && (
          <span key={p.key} title={`${p.title}: ${p.n}`} style={{ width: `${(p.n / total) * 100}%`, background: p.color }} />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-3 gap-x-3 gap-y-1.5">
        {parts.map((p) => (
          <li key={p.key} title={p.title} className="flex items-center gap-1.5 text-[12px]">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />
            <span className="mono text-ink-muted">{p.key}</span>
            {loading
              ? <BoneText className="ml-auto w-4" />
              : <span className="ml-auto tabular-nums">{p.n}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
