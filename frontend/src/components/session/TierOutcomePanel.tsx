"use client";
import type { SessionOutcome } from "@/hooks/useSessionDraft";
import { FaRegFlag } from "react-icons/fa";

const TIER_META = [
  { n: 0, label: "T0 — unaided", desc: "From understanding alone" },
  { n: 1, label: "T1 — pattern only", desc: "Needed tag (e.g. Sliding Window)" },
  { n: 2, label: "T2 — one hint", desc: "One sentence / key insight" },
  { n: 3, label: "T3 — approach video", desc: "Watched until approach stated" },
  { n: 4, label: "T4 — full solution", desc: "Transcribed with narration" },
] as const;

const OUTCOMES: SessionOutcome[] = ["solved", "unresolved", "gave_up"];

interface Props {
  tier: number;
  onTierChange: (n: number) => void;
  outcome: SessionOutcome;
  onOutcomeChange: (o: SessionOutcome) => void;
  debugCount: number;
  showDebugPrompt: boolean;
  onMarkWrong: () => void;
}

export function TierOutcomePanel({ tier, onTierChange, outcome, onOutcomeChange, debugCount, showDebugPrompt, onMarkWrong }: Props) {
  return (
    <div className="flex h-full flex-col rounded-[14px] border border-line bg-white p-5 space-y-5 h-full overflow-y-auto animate-fade-in-up stagger-3 hover-lift">
      <div>
        <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Outcome</div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {OUTCOMES.map((o) => (
            <button
              key={o}
              onClick={() => onOutcomeChange(o)}
              className={`rounded-full border py-2 text-sm font-medium capitalize transition ${
                outcome === o ? "bg-ink text-white border-ink" : "bg-paper border-line hover:bg-white text-ink-muted hover:text-ink"
              }`}
            >
              {o.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>
      {
        outcome == "solved" && (
          <div>
            <div className="mt-2 grid gap-2">
              {TIER_META.map((t) => (
                <button
                  key={t.n}
                  onClick={() => onTierChange(t.n)}
                  className={`text-left rounded-xl border p-3 flex items-center gap-3 transition ${
                    tier === t.n ? "bg-ink text-white border-ink" : "bg-paper border-line hover:bg-white hover:border-line-strong"
                  }`}
                >
                  <span className="mono text-[11px] px-2 py-1 rounded-full border bg-white text-ink border-line shrink-0">T{t.n}</span>
                  <div className="flex-1 min-w-0">
                    <div className={`text-sm font-medium leading-none ${tier === t.n ? "text-white" : "text-ink"}`}>{t.label}</div>
                    <div className={`text-xs mt-1 ${tier === t.n ? "text-white/70" : "text-ink-muted"}`}>{t.desc}</div>
                  </div>
                  {tier === t.n && <span className="mono text-xs shrink-0">●</span>}
                </button>
              ))}
            </div>
          </div>
        )
      }

      {
        outcome == "unresolved" && (
          <div className="rounded-xl border border-line bg-paper p-3">
            <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Debug loop — Wrong / TLE</div>
            <div className="flex items-center gap-2 mt-2">
              <div className="flex gap-1">
                {[0, 1].map((i) => (
                  <div
                    key={i}
                    className={`w-8 h-8 rounded-full border flex items-center justify-center mono text-xs shrink-0 ${
                      i < debugCount ? "bg-ink text-white border-ink" : "bg-white border-line text-ink-muted"
                    }`}
                  >
                    {i + 1}
                  </div>
                ))}
              </div>
              <span className="mono text-xs text-ink-muted">{debugCount}/2 debug attempts (~5 min each)</span>
            </div>
            <div className="mt-3 flex gap-2">
              <button onClick={onMarkWrong} disabled={debugCount >= 2} className="flex-1 rounded-full border border-line bg-white py-2 text-xs font-medium hover:bg-paper disabled:opacity-40">
                Try again
              </button>
              {showDebugPrompt && (
                <span className="mono text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-3 py-2">Cap reached → escalate to T4</span>
              )}
            </div>
          </div>
        )
      }
      {
        outcome == "gave_up" && (
          <div className="flex h-full flex-col justify-center items-center min-h-0 p-5">
            <FaRegFlag className="h-full w-full"/>
          </div>
        )
      }
    </div>
  );
}
