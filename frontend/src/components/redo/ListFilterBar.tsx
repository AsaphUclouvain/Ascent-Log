import type { ListFilter } from "@/lib/redo/types";

const OPTIONS: { value: ListFilter; label: string }[] = [
  { value: "all", label: "All lists" },
  { value: "neetcode-150", label: "NeetCode 150" },
  { value: "leetcode-practice", label: "Daily Practice" },
  { value: "sql-practice", label: "SQL Practice" },
];

interface Props {
  value: ListFilter;
  onChange: (v: ListFilter) => void;
}

export function ListFilterBar({ value, onChange }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2 animate-fade-in-up stagger-1">
      <span className="mono text-[11px] text-ink-muted">List:</span>
      {OPTIONS.map((opt) => (
        <button
          key={opt.value}
          onClick={() => onChange(opt.value)}
          className={`rounded-full px-3 py-1 text-xs mono border transition ${
            value === opt.value ? "bg-ink text-white border-ink" : "bg-white border-line hover:bg-paper"
          }`}
        >
          {opt.label}
        </button>
      ))}
      <span className="mono text-[11px] text-ink-muted ml-1 hidden sm:inline">Pre-interview: focus NeetCode 150 alone.</span>
    </div>
  );
}