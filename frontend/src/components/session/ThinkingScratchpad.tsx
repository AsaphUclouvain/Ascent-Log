"use client";
import { useState } from "react";
import type { ThoughtNote } from "@/hooks/useSessionDraft";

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
    <div className="flex flex-col rounded-[14px] border border-line bg-white p-5 h-full overflow-y-auto animate-fade-in-up stagger-2 hover-lift">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[16px] font-semibold">Thinking scratchpad</h2>
      </div>
      <div className="mt-3 flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Quick note… e.g. ‘try hashmap for O(1) lookup — edge: duplicates’"
          className="flex-1 min-w-0 rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none focus:bg-white focus:border-ink"
        />
        <button onClick={submit} className="shrink-0 rounded-full bg-ink text-white px-5 text-sm font-medium hover:bg-black">
          Add
        </button>
      </div>
      <div className="mt-3 flex min-h-0 flex-1 flex-col space-y-1.5 p-2">
        {thinkingLog.map((t, i) => (
          <div key={i} className="mono text-xs flex gap-2 items-start rounded-lg bg-paper border border-line px-2.5 py-1.5">
            <span className="text-ink-muted shrink-0">
              {new Date(t.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
            <span className="text-ink min-w-0 break-words">{t.note}</span>
          </div>
        ))}
        {thinkingLog.length === 0 && (
          <div className="mono flex flex-1 items-center justify-center text-xs text-ink-muted border border-dashed border-line rounded-xl py-6 text-center">
            No notes yet — jot what you’re considering as you work.
          </div>
        )}
      </div>
    </div>
  );
}
