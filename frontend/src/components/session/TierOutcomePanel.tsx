"use client";
import type { SessionOutcome } from "@/hooks/useSessionDraft";
import { WRONG_TRIES_CAP } from "@/lib/mastery";

const TIER_META = [
  { n: 0, label: "Unaided" },
  { n: 1, label: "Pattern only" },
  { n: 2, label: "One hint" },
  { n: 3, label: "Approach video" },
  { n: 4, label: "Full solution" },
] as const;

const OUTCOME_LABEL: Record<SessionOutcome, string> = { solved: "Solved", unresolved: "Unresolved", gave_up: "Gave up" };

const OUTCOMES: SessionOutcome[] = ["solved", "unresolved", "gave_up"];

interface Props {
  tier: number;
  onTierChange: (n: number) => void;
  outcome: SessionOutcome;
  onOutcomeChange: (o: SessionOutcome) => void;
  debugCount: number;
  /** Wrong tries logged on this problem's earlier attempts, and how many attempts that was. */
  earlierWrongTries: number;
  earlierAttempts: number;
  showDebugPrompt: boolean;
  onMarkWrong: () => void;
}

export function TierOutcomePanel({ tier, onTierChange, outcome, onOutcomeChange, debugCount, earlierWrongTries, earlierAttempts, showDebugPrompt, onMarkWrong }: Props) {
  return (
    <div className="flex h-full flex-col rounded-lg border border-line bg-surface p-4 gap-4 overflow-y-auto">
      <div>
        <div className="text-[13px] font-semibold">Outcome</div>
        <div className="mt-2 inline-flex rounded-md border border-line-strong p-0.5">
          {OUTCOMES.map((o) => (
            <button
              key={o}
              onClick={() => onOutcomeChange(o)}
              className={`rounded px-3 py-1 text-[13px] font-medium transition ${
                outcome === o ? "bg-ink text-on-ink" : "text-ink-muted hover:text-ink"
              }`}
            >
              {OUTCOME_LABEL[o]}
            </button>
          ))}
        </div>
      </div>

      {outcome === "solved" && (
        <div>
          <div className="text-[13px] font-semibold">Help needed</div>
          <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tier">
            {TIER_META.map((t) => (
              <button
                key={t.n}
                role="radio"
                aria-checked={tier === t.n}
                onClick={() => onTierChange(t.n)}
                title={t.label}
                className={`rounded-md border px-2.5 py-1 mono text-[12px] font-semibold transition tier-${t.n} ${
                  tier === t.n ? "ring-2 ring-offset-1 ring-current" : "opacity-60 hover:opacity-100"
                }`}
              >
                T{t.n}
              </button>
            ))}
            <span className="self-center text-[13px] text-ink-muted ml-1">{TIER_META[tier]?.label}</span>
          </div>
        </div>
      )}

      {outcome !== "gave_up" && (
        <div>
          <div className="text-[13px] font-semibold">Wrong tries</div>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            {Array.from({ length: WRONG_TRIES_CAP }, (_, i) => (
              <span
                key={i}
                className={`w-7 h-7 rounded-full border flex items-center justify-center mono text-xs ${
                  i < debugCount ? "bg-ink text-on-ink border-ink" : "bg-surface border-line text-ink-muted"
                }`}
              >
                {i + 1}
              </span>
            ))}
            <button onClick={onMarkWrong} disabled={debugCount >= WRONG_TRIES_CAP} className="ml-1 rounded-md border border-line-strong bg-surface px-3 py-1 text-[13px] font-medium hover:bg-paper disabled:opacity-40">
              Wrong / TLE
            </button>
            {showDebugPrompt && <span className="text-[12px] text-warn">Cap reached: log as T4</span>}
          </div>
          {earlierAttempts > 0 && (
            <div className="mt-2 text-[12px] text-ink-muted" title="Wrong tries from this problem's earlier attempts. The cap applies to each attempt.">
              {earlierWrongTries + debugCount} in total · {earlierWrongTries} over {earlierAttempts} earlier attempt{earlierAttempts === 1 ? "" : "s"}
            </div>
          )}
        </div>
      )}

      {outcome === "gave_up" && (
        <div className="flex flex-1 items-center justify-center text-line-strong">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" aria-label="Gave up"><path d="M5 21V4M5 4h11l-2 4 2 4H5" strokeLinejoin="round" /></svg>
        </div>
      )}
    </div>
  );
}
