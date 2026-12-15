import Link from "next/link";
import TierBadge from "@/components/ui/TierBadge";
import MasteryMeter from "@/components/ui/MasteryMeter";
import type { QueueTone, RedoItem } from "@/lib/redo/types";
import { capLabelForTier } from "@/lib/redo/rules";
import { problemReviewPath } from "@/lib/routes";
import { isAfterToday, localDateString, shortDate } from "@/lib/dates";
import { Bone, BoneText, Loading, boneWidth } from "@/components/ui/Skeleton";

interface Props {
  item: RedoItem;
  tone: QueueTone;
  index: number;
  onComplete: (id: number) => void;
  onSnooze: (id: number) => void;
  showSnoozedMeta?: boolean;
  isCompleted?: boolean;
}

function dueLabel(iso: string) {
  const today = localDateString();
  if (iso < today) return "Overdue";
  if (iso === today) return "Today";
  return shortDate(iso);
}

const ROW = "grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_44px_80px_76px_104px] items-center gap-3 px-4 py-2.5 border-b border-line/70 last:border-0";
const iconBtn = "w-8 h-8 inline-flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-paper transition";

/** One redo as a table row: title, tier, mastery bar, due date, and icon actions. */
export function QueueCard({ item: r, tone, onComplete, onSnooze, showSnoozedMeta, isCompleted }: Props) {
  const tier = r.tier_at_creation ?? 0;
  const cap = capLabelForTier(tier);
  const href = problemReviewPath(r.problem_id!, r.attempt_id);
  const due = dueLabel(r.due_date);
  const snoozesLeft = r.snoozes_left;
  const noSnoozesLeft = snoozesLeft === 0;
  // A redo opens on its due date: it can't be marked done before then.
  const notDueYet = isAfterToday(r.due_date);

  return (
    <div className={`group ${ROW} hover:bg-paper`}>
      <Link href={href} className="min-w-0">
        <div className={`text-[14px] font-medium truncate group-hover:text-accent ${isCompleted ? "text-ink-muted" : ""}`}>{r.problem_title}</div>
        <div className="text-[12px] text-ink-muted truncate">
          {[r.difficulty, (r.patterns || [])[0]].filter(Boolean).join(" · ")}
          {tone === "snoozed" && ` · snoozed ×${r.snoozed_count ?? 1}`}
          {showSnoozedMeta && r.reason && <span title={r.reason}> · {r.reason}</span>}
        </div>
      </Link>
      <span className="hidden sm:block"><TierBadge tier={tier} size="xs" /></span>
      <span className="hidden sm:block">{r.mastery_weight != null ? <MasteryMeter weight={r.mastery_weight} mastered={r.mastered} /> : null}</span>
      <span className={`hidden sm:block text-[13px] ${due === "Overdue" || due === "Today" ? "text-accent font-medium" : "text-ink-muted"}`}>
        {isCompleted ? (r.completed_at ? new Date(r.completed_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "") : due}
      </span>
      {isCompleted ? (
        <span className="text-[12px] text-ink-muted text-right">Done</span>
      ) : (
        <div className="flex items-center justify-end gap-0.5">
          <Link href={href} className={iconBtn} title="Review (1–2 min)" aria-label="Review">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
          </Link>
          <button
            onClick={() => onComplete(r.id)}
            disabled={notDueYet}
            className={`${iconBtn} disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-ink-muted`}
            title={notDueYet ? `Opens on ${due}. It can't be marked done before then.` : "Mark done"}
            aria-label="Mark done"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <button
            onClick={() => onSnooze(r.id)}
            disabled={noSnoozesLeft}
            className={`${iconBtn} disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-ink-muted`}
            title={noSnoozesLeft ? "No snoozes left for this problem (3 used). Do the redo or mark it done." : `Snooze (up to ${cap}${snoozesLeft != null ? `, ${snoozesLeft} left` : ""})`}
            aria-label="Snooze"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2M9 2h6" strokeLinecap="round" /></svg>
          </button>
        </div>
      )}
    </div>
  );
}

/** Queue rows while the queue loads: the same grid, with bones for each cell. */
export function QueueCardBones({ count }: { count: number }) {
  return (
    <Loading label="Loading the queue">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={ROW}>
          <div className="min-w-0">
            <BoneText className="text-[14px] font-medium" w={boneWidth(i, 40, 40)} />
            <BoneText className="text-[12px]" w={boneWidth(i + 3, 25, 25)} />
          </div>
          <span className="hidden sm:block"><Bone className="h-[22px] w-7 rounded-md" /></span>
          <span className="hidden sm:block"><Bone className="h-1.5 w-14 rounded-full" /></span>
          <BoneText className="hidden sm:block text-[13px] w-12" />
          <div className="flex items-center justify-end gap-0.5">
            {[0, 1, 2].map((b) => <span key={b} className="w-8 h-8 inline-flex items-center justify-center"><Bone className="h-4 w-4 rounded" /></span>)}
          </div>
        </div>
      ))}
    </Loading>
  );
}
