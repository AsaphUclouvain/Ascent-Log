import type { SnoozeDraft } from "@/lib/redo/types";
import { SNOOZE_DELAY_OPTIONS } from "@/lib/redo/rules";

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
    <div className="rounded-xl border border-line-strong bg-[#F7F3EA] p-4 animate-fade-in">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Snooze intentionally</div>
          <p className="mono text-xs text-ink-muted mt-1 max-w-[60ch]">
            Choose a reason and delay. Caps protect focus: Tier 0–1 ≤7d · Tier 2 ≤5d · Tier 3–4 ≤3d. History stays auditable in{" "}
            <span className="text-ink">reason</span>.
          </p>
        </div>
        <button onClick={onCancel} className="mono text-xs border border-line bg-white rounded-full px-3 py-1 hover:bg-paper">
          Cancel
        </button>
      </div>
      <div className="mt-3 grid sm:grid-cols-[120px_1fr_auto] gap-3 items-end">
        <label className="mono text-xs">
          <span className="block text-ink-muted mb-1">Delay</span>
          <select
            value={draft.days}
            onChange={(e) => onChange({ ...draft, days: Number(e.target.value) })}
            className="w-full rounded-full border border-line bg-white px-3 py-2 text-sm"
          >
            {SNOOZE_DELAY_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {d} day{d !== 1 ? "s" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="mono text-xs">
          <span className="block text-ink-muted mb-1">Reason (required)</span>
          <input
            value={draft.reason}
            onChange={(e) => onChange({ ...draft, reason: e.target.value })}
            placeholder="e.g. focus on graphs this week, will return"
            className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-ink"
          />
        </label>
        <button onClick={onSubmit} disabled={submitting} className="rounded-full bg-ink text-white px-5 py-2 text-sm font-medium hover:bg-black disabled:opacity-50">
          {submitting ? "Shifting…" : "Shift forward"}
        </button>
      </div>
      {error && <div className="mono text-xs text-red-600 mt-2">{error}</div>}
    </div>
  );
}