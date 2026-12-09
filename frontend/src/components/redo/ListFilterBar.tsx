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
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as ListFilter)}
      aria-label="List"
      className="rounded-md border border-line-strong bg-white px-2.5 py-1.5 text-[13px]"
    >
      {OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
