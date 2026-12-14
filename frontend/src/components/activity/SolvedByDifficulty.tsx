import { DIFFICULTIES, DIFFICULTY_HEX } from "@/lib/difficulty";
import { BoneText } from "@/components/ui/Skeleton";

/**
 * Distinct problems solved in the period, split by difficulty, as three bars.
 * Without data (loading) the labels stay and the numbers are bones.
 */
export default function SolvedByDifficulty({ total, byDifficulty = {} }: { total?: number; byDifficulty?: Record<string, number> }) {
  const loading = total == null;
  const max = Math.max(1, ...DIFFICULTIES.map((d) => byDifficulty[d] ?? 0));
  return (
    <div>
      <div className="flex items-baseline gap-1.5">
        {loading
          ? <BoneText className="w-[1.5em] text-[28px] font-bold leading-none" />
          : <span className="text-[28px] font-bold leading-none tabular-nums">{total}</span>}
        <span className="text-[12px] text-ink-muted">problems</span>
      </div>
      <ul className="mt-4 space-y-2.5">
        {DIFFICULTIES.map((d) => {
          const n = byDifficulty[d] ?? 0;
          return (
            <li key={d} className="grid grid-cols-[56px_minmax(0,1fr)_28px] items-center gap-2">
              <span className="text-[12px] font-medium" style={{ color: DIFFICULTY_HEX[d] }}>{d}</span>
              <span className="h-1.5 rounded-full bg-[#EBEEF2] overflow-hidden">
                <span className="block h-full rounded-full" style={{ width: `${(n / max) * 100}%`, background: DIFFICULTY_HEX[d] }} />
              </span>
              {loading
                ? <BoneText className="text-[12px]" />
                : <span className="text-right text-[12px] tabular-nums text-ink-muted">{n}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
