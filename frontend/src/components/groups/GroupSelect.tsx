"use client";
import { useGroups } from "@/lib/queries";
import { ALL_GROUP } from "@/lib/api";

interface Props {
  /** "all" or a group slug. */
  value: string;
  onChange: (value: string) => void;
  /** Only groups the mastery map offers: the server leaves out SQL and Manual entries (D82). */
  mapOnly?: boolean;
  className?: string;
}

/**
 * The one group filter: "All", then every group from the API (NeetCode 150, Blind 75,
 * All SQL, Manual entries, ...). Sources are never in it. Used by Problems, Redo and Patterns.
 */
export function GroupSelect({ value, onChange, mapOnly = false, className }: Props) {
  const { data: groups } = useGroups();
  const options = [{ slug: ALL_GROUP, name: "All" }, ...(groups ?? []).filter((g) => !mapOnly || g.on_map)];
  // Keep the current value selectable while the groups load.
  if (!options.some((o) => o.slug === value)) options.push({ slug: value, name: value });
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Group"
      className={className ?? "rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-[13px]"}
    >
      {options.map((o) => (
        <option key={o.slug} value={o.slug}>
          {o.name}
        </option>
      ))}
    </select>
  );
}
