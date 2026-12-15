/**
 * Empty states: a light outline icon and at most a couple of words, instead
 * of a sentence. One set, used on every page.
 */
export type EmptyKind = "queue" | "attempts" | "search" | "notes" | "code" | "chart" | "list";

const paths: Record<EmptyKind, React.ReactNode> = {
  queue: (<><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.6 2.5L16 9.5" /></>),
  attempts: <path d="M3 20l6-10 4 6 2-3 6 7z" />,
  search: (<><circle cx="11" cy="11" r="6" /><path d="M16 16l4 4M9 11h4" /></>),
  notes: (<><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h3" /></>),
  code: <path d="M9 8l-4 4 4 4M15 8l4 4-4 4" />,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  list: (<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 9h18M8 13h3" /></>),
};

export default function EmptyIcon({
  kind = "list",
  label,
  size = 44,
  className = "py-10",
  children,
}: {
  kind?: EmptyKind;
  label?: string;
  size?: number;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={`flex flex-col items-center justify-center gap-2 text-center ${className}`} role="status">
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="var(--line-strong)" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {paths[kind]}
      </svg>
      {label && <span className="text-[13px] text-ink-faint">{label}</span>}
      {children}
    </div>
  );
}
