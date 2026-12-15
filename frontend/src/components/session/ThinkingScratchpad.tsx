"use client";
import { useState } from "react";
import type { ThoughtNote } from "@/hooks/useSessionDraft";
import EmptyIcon from "@/components/ui/EmptyIcon";

interface Props {
  thinkingLog: ThoughtNote[];
  onAdd: (note: string) => void;
}

export function ThinkingScratchpad({ thinkingLog, onAdd }: Props) {
  const [draft, setDraft] = useState("");

  const submit = () => {
    if (!draft.trim()) return;
    onAdd(draft.trim());
    setDraft("");
  };

  return (
    // Only the notes scroll, so the input stays in reach however many notes there are.
    <div className="flex flex-col rounded-lg border border-line bg-surface p-4 h-full overflow-hidden">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[13px] font-semibold">Scratchpad</h2>
      </div>
      <div className="mt-3 flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Quick thought, Enter to add"
          className="flex-1 min-w-0 rounded-md border border-line-strong bg-surface px-3 py-1.5 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
        />
        <button onClick={submit} className="shrink-0 rounded-md bg-ink text-on-ink px-4 text-sm font-medium hover:opacity-90">
          Add
        </button>
      </div>
      <div className="scroll-thin mt-2 flex min-h-0 flex-1 flex-col overflow-y-auto">
        {thinkingLog.map((t, i) => (
          <div key={i} className="text-[13px] flex gap-2 items-start px-1 py-1 border-b border-line/70 last:border-0">
            <span className="mono text-[11px] text-ink-muted shrink-0 pt-0.5">
              {new Date(t.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </span>
            <span className="text-ink min-w-0 break-words">{t.note}</span>
          </div>
        ))}
        {thinkingLog.length === 0 && (
          <EmptyIcon kind="notes" size={32} className="flex-1 py-4" />
        )}
      </div>
    </div>
  );
}
