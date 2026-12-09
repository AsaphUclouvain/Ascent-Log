import Link from "next/link";
import TierBadge from "@/components/ui/TierBadge";
import type { QueueTone, RedoItem } from "@/lib/redo/types";
import { capLabelForTier } from "@/lib/redo/rules";

const TONE_STYLES: Record<QueueTone, string> = {
  ready: "border-line bg-white",
  upcoming: "border-line bg-paper",
  snoozed: "border-amber-200/60 bg-[#FFFBEB]",
  completed: "border-line bg-white opacity-80",
};

interface Props {
  item: RedoItem;
  tone: QueueTone;
  index: number;
  onComplete: (id: number) => void;
  onSnooze: (id: number) => void;
  showSnoozedMeta?: boolean;
  isCompleted?: boolean;
}

function MasteryDots({ done, required }: { done: number; required: number }) {
  const shown = Math.min(done, required);
  const left = Math.max(0, required - done);
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2 py-0.5"
      title={`${shown} of ${required} clean redos done. A clean redo is a solve at Tier 0–1. ${left ? `${left} more to master it.` : "Mastered."}`}
    >
      {Array.from({ length: required }, (_, i) => (
        <span key={i} className={`h-1.5 w-1.5 rounded-full ${i < shown ? "bg-emerald-500" : "bg-stone-300"}`} aria-hidden />
      ))}
      <span className="mono text-[10px] text-ink-muted ml-0.5">
        {left ? `${left} to master` : "mastered"}
      </span>
    </span>
  );
}

export function QueueCard({ item: r, tone, index, onComplete, onSnooze, showSnoozedMeta, isCompleted }: Props) {
  const tier = r.tier_at_creation ?? 0;
  const cap = capLabelForTier(tier);

  return (
    <div
      className={`rounded-xl border ${TONE_STYLES[tone]} p-4 flex gap-4 items-start hover-lift animate-fade-in-up group`}
      style={{ animationDelay: `${index * 30}ms` }}
    >
      <Link href={`/problems/${r.problem_id}/review?attempt_id=${r.attempt_id}`} className="flex-1 min-w-0 text-left hover:opacity-90">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[14px] font-medium group-hover:underline decoration-dotted ${isCompleted ? "line-through decoration-ink-muted" : ""}`}>
            {r.problem_title}
          </span>
          <TierBadge tier={tier} size="xs" />
          {r.status === "snoozed" && (
            <span className="mono text-[10px] border border-amber-300 bg-amber-50 text-amber-800 rounded-full px-2 py-0.5">
              snoozed ×{r.snoozed_count ?? 1}
            </span>
          )}
          {isCompleted && <span className="mono text-[10px] border border-line bg-paper rounded-full px-2 py-0.5">completed</span>}
          {r.mastery_required ? <MasteryDots done={r.mastery_done ?? 0} required={r.mastery_required} /> : null}
          {!isCompleted && <span className="mono text-[11px] text-ink-muted hidden sm:inline">→ Review</span>}
        </div>
        <div className="mono text-[11px] text-ink-muted mt-1">
          {r.difficulty} • {(r.patterns || []).join(", ") || "—"} • due {r.due_date}
          {r.status && (
            <span className="ml-2">
              · {r.status}
              {r.snoozed_count ? ` · snoozed ${r.snoozed_count}×` : ""}
            </span>
          )}
          {!isCompleted && <span className="ml-2 hidden sm:inline">· cap {cap}</span>}
        </div>
        {showSnoozedMeta && r.reason && <div className="mono text-[11px] text-ink-muted mt-1 line-clamp-2">reason: {r.reason}</div>}
        {!showSnoozedMeta && (
          <div className="mono text-[11px] text-ink-muted mt-1 hidden sm:block">
            From attempt #{r.attempt_id} — click to Review (1–2 min) · redo interval set by tier &amp; confidence.
          </div>
        )}
      </Link>
      {!isCompleted ? (
        <div className="flex flex-col gap-1.5 shrink-0">
          <Link
            href={`/problems/${r.problem_id}/review?attempt_id=${r.attempt_id}`}
            className="rounded-full bg-ink text-white px-4 py-1.5 text-xs font-medium hover:bg-black transition hover-lift text-center"
          >
            Review
          </Link>
          <div className="flex gap-1">
            <button onClick={() => onComplete(r.id)} className="flex-1 rounded-full border border-line bg-paper px-3 py-1.5 text-[11px] mono hover:bg-white transition">
              Done
            </button>
            <button
              onClick={() => onSnooze(r.id)}
              className="flex-1 rounded-full border border-line bg-paper px-3 py-1.5 text-[11px] mono hover:bg-white transition"
              title={`Snooze (cap ${cap})`}
            >
              Snooze
            </button>
          </div>
        </div>
      ) : (
        <div className="mono text-[11px] text-ink-muted shrink-0 text-right">
          completed
          <br />
          {r.completed_at ? new Date(r.completed_at).toLocaleDateString() : ""}
        </div>
      )}
    </div>
  );
}