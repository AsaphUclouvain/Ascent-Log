"use client";
import Link from "next/link";
import type { Attempt } from "@/lib/api";
import { useMastery } from "@/lib/queries";
import { fmt } from "@/lib/sessionKeys";

interface Props {
  result: Attempt;
  onLogAnother: () => void;
}

export function DoneScreen({ result, onLogAnother }: Props) {
  const { data, isLoading } = useMastery(result.problem_id);
  const m = (data ?? []).find((x) => x.problem_id === result.problem_id);
  const clean = result.outcome === "solved" && (result.tier_reached ?? 4) <= 1;

  let headline = "Redo scheduled by tier.";
  if (m?.mastered) headline = "Mastered. This problem leaves your redo queue for good.";
  else if (m) {
    const left = m.remaining;
    headline = clean
      ? `Clean redo counted. ${left} more clean redo${left === 1 ? "" : "s"} to master it.`
      : `Redo scheduled. Master it with ${m.required} clean redo${m.required === 1 ? "" : "s"} (solved at Tier 0–1).`;
  }

  return (
    <div className="max-w-[720px] mx-auto px-4 py-8 sm:py-12">
      <div className="rounded-[14px] border border-line bg-white p-6 sm:p-8 text-center animate-fade-in-up">
        <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Entry logged</div>
        <h2 className="text-[22px] sm:text-[24px] font-serif font-semibold mt-2">
          {result.problem_title || `Problem #${result.problem_id}`} — Tier {result.tier_reached}
        </h2>
        <p className="text-sm text-ink mt-3">{isLoading ? "Updating your progress…" : headline}</p>

        {m && (
          <div className="mt-4 flex items-center justify-center gap-1.5" aria-label={`${Math.min(m.done, m.required)} of ${m.required} clean redos`}>
            {Array.from({ length: m.required }, (_, i) => (
              <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < m.done ? "bg-emerald-500" : "bg-stone-300"}`} />
            ))}
          </div>
        )}

        <dl className="mt-6 grid grid-cols-3 gap-2 text-left">
          {[
            ["Outcome", String(result.outcome).replace("_", " ")],
            ["Intake", fmt(result.intake_seconds ?? 0)],
            ["Solve", fmt(result.solve_seconds ?? 0)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-line bg-paper px-3 py-2">
              <dt className="mono text-[10px] uppercase tracking-widest text-ink-muted">{k}</dt>
              <dd className="text-sm font-medium capitalize mt-0.5">{v}</dd>
            </div>
          ))}
        </dl>

        <p className="mono text-[11px] text-ink-muted mt-4">No streaks to break — missed days just shift forward.</p>

        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          <button onClick={onLogAnother} className="rounded-full border border-line px-5 py-2 text-sm hover:bg-paper">
            Log another
          </button>
          <Link href="/redo" className="rounded-full bg-ink text-white px-5 py-2 text-sm hover:bg-black">
            View redo queue →
          </Link>
        </div>
      </div>
    </div>
  );
}
