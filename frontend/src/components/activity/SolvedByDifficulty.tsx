import { DIFFICULTIES, DIFFICULTY_FILL } from "@/lib/difficulty";
import { BoneText } from "@/components/ui/Skeleton";

type Props = { total?: number; byDifficulty?: Record<string, number>; outOf?: Record<string, number> };

/**
 * Distinct problems solved in the period, split by difficulty, as three bars.
 * Each bar is solved out of that difficulty's problems in the user's catalogue
 * (decision 81), so one easy solve is a sliver, not a full bar.
 * Without data (loading) the labels stay and the numbers are bones.
 */
export default function SolvedByDifficulty({ total, byDifficulty = {}, outOf = {} }: Props) {
  const loading = total == null;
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
          const of = outOf[d] ?? 0; // the server keeps solved <= total
          return (
            <li key={d} className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-2">
              <span className="text-[12px] font-medium" style={{ color: DIFFICULTY_FILL[d] }}>{d}</span>
              <span className="h-1.5 rounded-full bg-track overflow-hidden">
                <span className="block h-full rounded-full" style={{ width: `${of ? (n / of) * 100 : 0}%`, background: DIFFICULTY_FILL[d] }} />
              </span>
              {loading
                ? <BoneText className="w-[3.5em] text-[12px]" />
                : (
                  <span className="text-right text-[12px] tabular-nums text-ink-muted">
                    <span className="text-ink">{n}</span>
                    <span>/{of}</span>
                  </span>
                )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
