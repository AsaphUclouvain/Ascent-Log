import type { ReactNode } from "react";

interface Props {
  className?: string;
  children: ReactNode;
}

export function EmptyState({ className = "bg-paper py-6 text-xs", children }: Props) {
  return (
    <div className={`rounded-xl border border-dashed border-line text-center mono text-ink-muted ${className}`}>
      {children}
    </div>
  );
}