"use client";
import type { Problem } from "@/lib/api";

interface Props {
  selected: Problem | null;
  onDiscard: () => void;
}

export function DraftBar({ selected, onDiscard }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-[#FDFBF7] px-3 py-2">
      <span className="mono text-[11px] text-ink-muted">Draft auto-saved · survives refresh</span>
      {selected && (
        <span className="mono text-[11px] text-ink-muted">
          · share via <span className="bg-white border border-line rounded px-1.5 py-0.5">?problem={selected.id}</span>
        </span>
      )}
      <span className="mono text-[11px] text-ink-muted">· timers & notes kept locally</span>
      <button
        onClick={onDiscard}
        className="ml-auto mono text-[11px] border border-line rounded-full bg-white px-3 py-1 hover:bg-paper"
        title="Clear locally-saved draft (does not delete logged ascents)"
      >
        Discard draft
      </button>
    </div>
  );
}
