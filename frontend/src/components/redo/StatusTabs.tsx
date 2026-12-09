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
    <div className="flex flex-wrap items-center gap-2 animate-fade-in-up stagger-1">
      {tabs.map(({ id, label, count }) => (
        <button
          key={id}
          onClick={() => onChange(id)}
          className={`rounded-full px-3.5 py-1.5 text-xs mono border transition hover-lift ${
            active === id ? "bg-ink text-white border-ink" : "bg-white border-line hover:bg-paper text-ink-muted"
          }`}
        >
          {label} {count > 0 && <span className={`ml-1 ${active === id ? "opacity-70" : "opacity-60"}`}>· {count}</span>}
        </button>
      ))}
      <span className="mono text-[11px] text-ink-muted ml-2 hidden sm:inline">Tier 4 surfaces first · Due items first</span>
    </div>
  );
}