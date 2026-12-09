"use client";
import { fmt } from "@/lib/sessionKeys";
import type { SessionPhase, SessionOutcome } from "@/hooks/useSessionDraft";

/** Time budgets from the protocol: intake should be short, solve has a 20-min soft cap. */
export const INTAKE_BUDGET_SEC = 5 * 60;
export const SOLVE_CAP_SEC = 20 * 60;
/** Warn (blink) this long before a budget runs out. */
const WARN_BEFORE_SEC = 2 * 60;

export type TimeLevel = "calm" | "warn" | "over";

export function timeLevel(seconds: number, budget: number): TimeLevel {
  if (seconds >= budget) return "over";
  if (seconds >= budget - WARN_BEFORE_SEC) return "warn";
  return "calm";
}

const LEVEL_STYLE: Record<TimeLevel, { pill: string; text: string; dot: string }> = {
  calm: { pill: "bg-emerald-50 border-emerald-200", text: "text-emerald-800", dot: "bg-emerald-500" },
  warn: { pill: "bg-amber-50 border-amber-300", text: "text-amber-800", dot: "bg-amber-500" },
  over: { pill: "bg-red-50 border-red-300", text: "text-red-700", dot: "bg-red-500" },
};

interface Props {
  phase: SessionPhase;
  intakeSec: number;
  solveSec: number;
  intakeGateOk: boolean;
  canStart: boolean;
  outcome: SessionOutcome;
  /** Start fresh, or resume a paused session (time already on the clock). */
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
  const paused = phase === "idle" && intakeSec + solveSec > 0;
  const intakeLevel = timeLevel(intakeSec, INTAKE_BUDGET_SEC);
  const solveLevel = timeLevel(solveSec, SOLVE_CAP_SEC);
  const solveLeft = Math.max(0, SOLVE_CAP_SEC - solveSec);

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl sm:rounded-full border border-line bg-white px-3 py-1.5 animate-fade-in-up">
      <TimerPill
        label="Intake"
        title={`Reading and planning. Budget ${INTAKE_BUDGET_SEC / 60} min.`}
        seconds={intakeSec}
        active={phase === "intake"}
        dim={phase === "solve"}
        level={intakeLevel}
      />
      <TimerPill
        label="Solve"
        title={`From finished intake to working code. Soft cap ${SOLVE_CAP_SEC / 60} min.`}
        seconds={solveSec}
        active={phase === "solve"}
        dim={phase === "idle" && solveSec === 0}
        level={solveLevel}
      />

      <div className="w-px h-4 bg-line mx-0.5 hidden sm:block" />

      {phase === "idle" && (
        <button
          onClick={onStart}
          disabled={!canStart}
          title={!canStart ? "Pick a problem first" : undefined}
          className="rounded-full bg-ink text-white px-3 py-1 text-xs font-medium disabled:opacity-40 hover:bg-black"
        >
          {paused ? "Resume" : "Start"}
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
      {(phase === "intake" || phase === "solve") && (
        <button onClick={onPause} className="rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium hover:bg-white">
          Pause
        </button>
      )}
      {(phase !== "idle" || paused) && (
        <button
          onClick={onReset}
          title="Reset both timers to 0:00"
          aria-label="Reset timers"
          className="rounded-full border border-line w-6 h-6 flex items-center justify-center text-xs hover:bg-white"
        >
          ↺
        </button>
      )}

      {phase === "idle" && !paused && canStart && (
        <span className="mono text-[11px] text-ink-muted">Plan something: press Start, then fill the intake.</span>
      )}
      {phase === "idle" && !canStart && <span className="mono text-[11px] text-ink-muted">Pick a problem to plan your session.</span>}
      {phase === "intake" && !intakeGateOk && (
        <span className="mono text-[11px] text-amber-800">Plan first: fill Input, Output, Constraints and Examples to unlock Solve.</span>
      )}
      {phase === "solve" && solveLevel === "warn" && (
        <span className="mono text-[11px] text-amber-800 timer-blink" role="status">
          {fmt(solveLeft)} left before the 20-min cap
        </span>
      )}

      {(phase === "solve" || paused) && solveSec >= SOLVE_CAP_SEC && (
        <button
          onClick={onMarkUnresolved}
          title="20-min mark — okay to leave unresolved and revisit tomorrow."
          className={`rounded-full px-2 py-1 text-[11px] font-medium border transition ${
            outcome === "unresolved" ? "bg-ink text-white border-ink" : "bg-red-50 border-red-300 text-red-800 hover:bg-white"
          }`}
        >
          {outcome === "unresolved" ? "✓ unresolved" : "20m · mark unresolved"}
        </button>
      )}
    </div>
  );
}

function TimerPill({
  label,
  title,
  seconds,
  active,
  dim,
  level,
}: {
  label: string;
  title: string;
  seconds: number;
  active: boolean;
  dim: boolean;
  level: TimeLevel;
}) {
  const style = LEVEL_STYLE[level];
  const blink = active && level !== "calm";
  return (
    <div
      title={title}
      className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 border transition-colors ${
        active ? style.pill : "bg-paper border-line"
      } ${dim ? "opacity-50" : ""}`}
    >
      {active && <span className={`w-1.5 h-1.5 rounded-full ${style.dot} ${blink ? "timer-blink" : "animate-pulse"}`} />}
      <span className="mono text-[10px] tracking-widest uppercase text-ink-muted">{label}</span>
      <span
        className={`mono text-[13px] font-medium tabular-nums ${active || seconds > 0 ? style.text : ""} ${blink ? "timer-blink" : ""}`}
      >
        {fmt(seconds)}
      </span>
    </div>
  );
}
