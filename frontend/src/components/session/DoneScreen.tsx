"use client";
import Link from "next/link";
import type { Attempt } from "@/lib/api";
import { useMastery } from "@/lib/queries";
import { fmt } from "@/lib/sessionKeys";
import TierBadge from "@/components/ui/TierBadge";
import MasteryDots from "@/components/ui/MasteryDots";
import Spinner from "@/components/ui/Spinner";

interface Props {
  result: Attempt;
  onLogAnother: () => void;
}

export function DoneScreen({ result, onLogAnother }: Props) {
  const { data, isLoading } = useMastery(result.problem_id);
  const m = (data ?? []).find((x) => x.problem_id === result.problem_id);
  const clean = result.outcome === "solved" && (result.tier_reached ?? 4) <= 1;

  let headline = "Redo scheduled";
  if (m?.mastered) headline = "Mastered: off the redo queue";
  else if (m) headline = clean ? `Clean redo counted · ${m.remaining} to go` : `Redo scheduled · ${m.required} clean redos to master`;

  return (
    <div className="max-w-[720px] mx-auto px-4 py-8 sm:py-12">
      <div className="rounded-xl border border-line bg-white p-6 sm:p-8 text-center animate-fade-in-up">
        <svg className="mx-auto" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#1A7F37" strokeWidth="1.6" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.6 2.5L16 9.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <h2 className="text-[22px] font-bold mt-3 flex items-center justify-center gap-2 flex-wrap">
          {result.problem_title || `Problem #${result.problem_id}`} <TierBadge tier={result.tier_reached} size="xs" />
        </h2>
        <p className="text-sm text-ink-muted mt-2 flex justify-center">{isLoading ? <Spinner size={16} label="Updating your progress" /> : headline}</p>

        {m && (
          <div className="mt-3 flex justify-center"><MasteryDots done={m.done} required={m.required} /></div>
        )}

        <dl className="mt-6 grid grid-cols-3 gap-2 text-left">
          {[
            ["Outcome", String(result.outcome).replace("_", " ")],
            ["Intake", fmt(result.intake_seconds ?? 0)],
            ["Solve", fmt(result.solve_seconds ?? 0)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg border border-line px-3 py-2">
              <dt className="text-[12px] text-ink-muted">{k}</dt>
              <dd className="text-sm font-medium capitalize mt-0.5">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          <button onClick={onLogAnother} className="rounded-md border border-line-strong px-5 py-2 text-sm font-medium hover:bg-paper">
            Log another
          </button>
          <Link href="/redo" className="rounded-md bg-accent text-white px-5 py-2 text-sm font-semibold hover:bg-accent-dark">
            Redo queue
          </Link>
        </div>
      </div>
    </div>
  );
}
