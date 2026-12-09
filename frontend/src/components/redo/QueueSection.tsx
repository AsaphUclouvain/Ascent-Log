import type { ReactNode } from "react";

interface Props {
  title: string;
  hint?: ReactNode;
  countLabel: string;
  className?: string;
  children: ReactNode;
}

export function QueueSection({ title, hint, countLabel, className = "animate-fade-in-up", children }: Props) {
  return (
    <section className={className}>
      <div className="flex items-baseline gap-2 mb-2">
        <h2 className="mono text-[11px] tracking-widest uppercase text-ink-muted">{title}</h2>
        {hint}
        <span className="ml-auto mono text-[11px] text-ink-muted">{countLabel}</span>
      </div>
      {children}
    </section>
  );
}