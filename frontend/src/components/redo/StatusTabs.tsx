import type { StatusTab } from "@/lib/redo/types";

interface TabDef {
  id: StatusTab;
  label: string;
  count: number;
}

interface Props {
  tabs: TabDef[];
  active: StatusTab;
  onChange: (id: StatusTab) => void;
}

export function StatusTabs({ tabs, active, onChange }: Props) {
  return (
    <div className="flex items-center gap-1 border-b border-line overflow-x-auto" role="tablist">
      {tabs.map(({ id, label, count }) => (
        <button
          key={id}
          role="tab"
          aria-selected={active === id}
          onClick={() => onChange(id)}
          className={`relative px-3 py-2 text-[14px] whitespace-nowrap transition ${
            active === id ? "text-ink font-semibold" : "text-ink-muted hover:text-ink"
          }`}
        >
          {label}
          <span className={`ml-1.5 rounded-full px-1.5 text-[11px] ${active === id ? "bg-ink text-white" : "bg-[#EFF1F3] text-ink-muted"}`}>{count}</span>
          {active === id && <span className="absolute left-2 right-2 -bottom-px h-[2px] bg-accent" />}
        </button>
      ))}
    </div>
  );
}
