import type { SnoozeDraft } from "@/lib/redo/types";
import { SNOOZE_DELAY_OPTIONS } from "@/lib/redo/rules";
import { ButtonBusy } from "@/components/ui/Spinner";

interface Props {
  draft: SnoozeDraft;
  onChange: (next: SnoozeDraft) => void;
  onCancel: () => void;
  onSubmit: () => void;
  submitting: boolean;
  error?: string | null;
}

export function SnoozeDrawer({ draft, onChange, onCancel, onSubmit, submitting, error }: Props) {
  return (
    <div className="rounded-lg border border-line bg-surface p-4 shadow-sm animate-fade-in">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[14px] font-semibold">Snooze</div>
        </div>
        <button onClick={onCancel} className="text-[13px] rounded-md px-2 py-1 text-ink-muted hover:bg-paper">
          Cancel
        </button>
      </div>
      <div className="mt-3 grid sm:grid-cols-[120px_1fr_auto] gap-3 items-end">
        <label className="text-[13px]">
          <span className="block text-ink-muted mb-1">Delay</span>
          <select
            value={draft.days}
            onChange={(e) => onChange({ ...draft, days: Number(e.target.value) })}
            className="w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-sm"
          >
            {SNOOZE_DELAY_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {d} day{d !== 1 ? "s" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[13px]">
          <span className="block text-ink-muted mb-1">Reason</span>
          <input
            value={draft.reason}
            onChange={(e) => onChange({ ...draft, reason: e.target.value })}
            placeholder="e.g. focus on graphs this week, will return"
            className="w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
          />
        </label>
        <button onClick={onSubmit} disabled={submitting} className="rounded-md bg-accent text-white px-5 py-2 text-sm font-semibold hover:bg-accent-dark disabled:opacity-50">
          {submitting ? <ButtonBusy text="Shifting" /> : "Shift forward"}
        </button>
      </div>
      {error && <div className="mono text-xs text-red-600 mt-2">{error}</div>}
    </div>
  );
}