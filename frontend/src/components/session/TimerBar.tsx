"use client";
import { fmt } from "@/lib/sessionKeys";
import type { SessionPhase, SessionOutcome } from "@/hooks/useSessionDraft";

interface Props {
  phase: SessionPhase;
  intakeSec: number;
  solveSec: number;
  intakeGateOk: boolean;
  canStart: boolean;
  outcome: SessionOutcome;
  onStart: () => void;
  onSolve: () => void;
  onPause: () => void;
  onReset: () => void;
  onMarkUnresolved: () => void;
}

export function TimerBar({
  phase,
  intakeSec,
  solveSec,
  intakeGateOk,
  canStart,
  outcome,
  onStart,
  onSolve,
  onPause,
  onReset,
  onMarkUnresolved,
}: Props) {
  return (
    <div className="flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 animate-fade-in-up hover-lift">
      <TimerPill label="In" active={phase === "intake"} dim={phase === "solve"} seconds={intakeSec} dotClass="bg-amber-500" activeClass="bg-[#F7F3EA] border-amber-200" />
      <TimerPill label="Sv" active={phase === "solve"} dim={phase === "idle"} seconds={solveSec} dotClass="bg-ink" activeClass="bg-white border-ink" />

      <div className="w-px h-4 bg-line mx-0.5" />

      {phase === "idle" && (
        <button onClick={onStart} disabled={!canStart} className="rounded-full bg-ink text-white px-3 py-1 text-xs font-medium disabled:opacity-40 hover:bg-black">
          Start
        </button>
      )}
      {phase === "intake" && (
        <button
          onClick={onSolve}
          disabled={!intakeGateOk}
          title={!intakeGateOk ? "Fill all four intake fields to unlock Solve" : undefined}
          className="rounded-full bg-ink text-white px-3 py-1 text-xs font-medium disabled:opacity-40 hover:bg-black disabled:hover:bg-ink"
        >
          Solve →
        </button>
      )}
      {phase === "solve" && (
        <button onClick={onPause} className="rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium hover:bg-white">
          Pause
        </button>
      )}
      {(phase === "intake" || phase === "solve") && (
        <button onClick={onReset} title="Reset" className="rounded-full border border-line w-6 h-6 flex items-center justify-center text-xs hover:bg-white">
          ↺
        </button>
      )}

      {phase === "intake" && !intakeGateOk && (
        <span
          title="Fill all four intake fields to unlock Solve — this gate operationalizes the protocol."
          className="w-2 h-2 rounded-full bg-amber-500 animate-pulse cursor-help"
        />
      )}

      {phase === "solve" && solveSec >= 1200 && (
        <button
          onClick={onMarkUnresolved}
          title="20-min mark — okay to leave unresolved and revisit tomorrow."
          className={`rounded-full px-2 py-1 text-[11px] font-medium border transition ${
            outcome === "unresolved" ? "bg-ink text-white border-ink" : "bg-[#F7F3EA] border-amber-200 hover:bg-white"
          }`}
        >
          {outcome === "unresolved" ? "✓ unresolved" : "20m · mark unresolved"}
        </button>
      )}

      <span
        title="Intake and Solve are tracked independently. Switching is manual. Timer motion is subtle — no confetti, no streaks."
        className="mono text-[10px] text-ink-muted cursor-help ml-auto"
      >
        ⓘ
      </span>
    </div>
  );
}

function TimerPill({
  label,
  seconds,
  active,
  dim,
  dotClass,
  activeClass,
}: {
  label: string;
  seconds: number;
  active: boolean;
  dim: boolean;
  dotClass: string;
  activeClass: string;
}) {
  return (
    <div className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 border ${active ? activeClass : "bg-paper border-line"} ${dim ? "opacity-50" : ""}`}>
      {active && <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${dotClass}`} />}
      <span className="mono text-[10px] tracking-widest uppercase text-ink-muted">{label}</span>
      <span className="mono text-[13px] font-medium tabular-nums">{fmt(seconds)}</span>
    </div>
  );
}
