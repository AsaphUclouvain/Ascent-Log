"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import type { Attempt } from "@/lib/api";
import { useMastery } from "@/lib/queries";
import { fmt } from "@/lib/sessionKeys";
import TierBadge from "@/components/ui/TierBadge";
import MasteryMeter from "@/components/ui/MasteryMeter";
import { MASTERY_THRESHOLD, weightPhrase } from "@/lib/mastery";
import Spinner from "@/components/ui/Spinner";
import { ROUTES } from "@/lib/routes";

interface Props {
  result: Attempt;
  onLogAnother: () => void;
}

/** Small confetti pieces around the trophy, in the app's orange and greys. */
const CONFETTI = [
  { x: -70, y: -18, r: -20, c: "var(--accent)", d: 0 },
  { x: -48, y: -46, r: 30, c: "var(--ink-faint)", d: 60 },
  { x: -18, y: -62, r: -45, c: "var(--amber-500)", d: 120 },
  { x: 18, y: -62, r: 50, c: "var(--accent)", d: 40 },
  { x: 48, y: -46, r: -30, c: "var(--ink-muted)", d: 100 },
  { x: 70, y: -18, r: 15, c: "var(--ink-faint)", d: 20 },
  { x: -62, y: 18, r: 60, c: "var(--amber-500)", d: 140 },
  { x: 62, y: 18, r: -60, c: "var(--accent)", d: 80 },
];

/** Popup over the done screen when this attempt completed mastery. */
function MasteryCelebration({ result, weight, onClose }: { result: Attempt; weight: number; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  // Portal to <body>: an animated (transformed) parent would otherwise trap `fixed` inside it.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mastery-title"
        className="relative w-full max-w-[480px] max-h-[calc(100dvh-32px)] overflow-y-auto rounded-xl border border-line bg-surface p-6 sm:p-7 text-center shadow-xl animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 w-8 h-8 rounded-md hover:bg-paper text-ink-muted inline-flex items-center justify-center">✕</button>
        <div className="relative mx-auto h-20 w-20 flex items-center justify-center" aria-hidden>
          {CONFETTI.map((p, i) => (
            <span
              key={i}
              className="absolute left-1/2 top-1/2 h-2 w-1 rounded-[1px] confetti-piece"
              style={{
                background: p.c,
                ["--x" as string]: `${p.x}px`,
                ["--y" as string]: `${p.y}px`,
                ["--r" as string]: `${p.r}deg`,
                animationDelay: `${p.d}ms`,
              }}
            />
          ))}
          <span className="h-16 w-16 rounded-full bg-accent/10 flex items-center justify-center">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 4h8v5a4 4 0 0 1-8 0V4z" />
              <path d="M8 6H5a2 2 0 0 0 2.6 3.2M16 6h3a2 2 0 0 1-2.6 3.2" />
              <path d="M12 13v3M9 20h6M10 16h4l.5 4h-5l.5-4z" />
            </svg>
          </span>
        </div>

        <p className="text-[12px] font-semibold uppercase tracking-wide text-accent mt-4">Mastered</p>
        <h2 id="mastery-title" className="text-[22px] font-bold mt-1 flex items-center justify-center gap-2 flex-wrap">
          {result.problem_title || `Problem #${result.problem_id}`} <TierBadge tier={result.tier_reached} size="xs" />
        </h2>
        <p className="text-sm text-ink-muted mt-2">
          Nice work. This problem crossed the mastery line and leaves your redo queue.
        </p>
        <div className="mt-4 flex justify-center">
          <MasteryMeter weight={weight} mastered wide showLabel />
        </div>

        <div className="mt-6 rounded-lg border border-line bg-paper px-4 py-3 text-left flex gap-3" role="note">
          <svg className="shrink-0 mt-0.5" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--ink-muted)" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
            <circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" />
          </svg>
          <p className="text-[13px] text-ink-muted leading-relaxed">
            <span className="font-semibold text-ink">A metric, not a guarantee.</span> Mastery here only shows how you
            handled this problem across your attempts. It doesn&apos;t prove you&apos;ve fully mastered the idea behind it.
            Coming back to it, and to similar problems, is always worth it: you never practise too much.
          </p>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          <Link href={ROUTES.problems} className="rounded-md border border-line-strong px-5 py-2 text-sm font-medium hover:bg-paper">
            Pick a new problem
          </Link>
          <button onClick={onClose} autoFocus className="rounded-md bg-accent text-white px-5 py-2 text-sm font-semibold hover:bg-accent-dark">
            Nice, continue
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function DoneScreen({ result, onLogAnother }: Props) {
  const { data, isLoading } = useMastery(result.problem_id);
  const m = (data ?? []).find((x) => x.problem_id === result.problem_id);
  const weight = result.mastery_weight ?? m?.weight;
  const threshold = m?.threshold ?? MASTERY_THRESHOLD;

  const [celebrating, setCelebrating] = useState(!!result.just_mastered);

  const before = result.mastery_weight_before;
  const delta = weight != null && before != null ? weight - before : null;
  let headline = "Redo scheduled";
  const change = delta == null ? "" : delta >= 0 ? ` (+${delta.toFixed(1)})` : ` (${delta.toFixed(1)})`;
  if (result.mastered ?? m?.mastered) {
    headline = weight != null ? `Mastered: off the redo queue · ${weightPhrase(weight)}${change}` : "Mastered: off the redo queue";
  } else if (weight != null) {
    headline = `Redo scheduled · ${weightPhrase(weight)}${change}`;
  }

  return (
    <div className="max-w-[720px] mx-auto px-4 py-8 sm:py-12">
      <div className="rounded-xl border border-line bg-surface p-6 sm:p-8 text-center animate-fade-in-up">
        <svg className="mx-auto" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="var(--success)" strokeWidth="1.6" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.6 2.5L16 9.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <h2 className="text-[22px] font-bold mt-3 flex items-center justify-center gap-2 flex-wrap">
          {result.problem_title || `Problem #${result.problem_id}`} <TierBadge tier={result.tier_reached} size="xs" />
        </h2>
        <p className="text-sm text-ink-muted mt-2 flex justify-center">
          {isLoading && weight == null ? <Spinner size={16} label="Updating your progress" /> : headline}
        </p>

        {weight != null && (
          <div className="mt-3 flex justify-center">
            <MasteryMeter weight={weight} threshold={threshold} mastered={!!(result.mastered ?? m?.mastered)} wide />
          </div>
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
          <Link href={ROUTES.redo} className="rounded-md bg-accent text-white px-5 py-2 text-sm font-semibold hover:bg-accent-dark">
            Redo queue
          </Link>
        </div>
      </div>
      {celebrating && (
        <MasteryCelebration result={result} weight={result.mastery_weight ?? threshold} onClose={() => setCelebrating(false)} />
      )}
    </div>
  );
}
