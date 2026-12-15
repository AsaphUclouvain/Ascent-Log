import type { ReactNode } from "react";

interface Props {
  title: string;
  hint?: ReactNode;
  countLabel: ReactNode;
  className?: string;
  children: ReactNode;
}

export function QueueSection({ title, hint, countLabel, className = "", children }: Props) {
  return (
    <section className={`rounded-lg border border-line bg-surface overflow-hidden ${className}`}>
      <div className="flex items-center gap-2 px-4 h-10 border-b border-line bg-surface-2">
        <h2 className="text-[13px] font-semibold">{title}</h2>
        {hint}
        <span className="ml-auto text-[12px] text-ink-muted">{countLabel}</span>
      </div>
      {children}
    </section>
  );
}
