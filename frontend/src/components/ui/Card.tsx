import type { LucideIcon } from "lucide-react";

/** A white card with a one-line header: icon, title, and an optional action on the right. */
export default function Card({
  title,
  icon: Icon,
  action,
  className = "",
  bodyClassName = "",
  children,
}: {
  title: React.ReactNode;
  icon?: LucideIcon;
  action?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`min-w-0 rounded-lg border border-line bg-surface ${className}`}>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-2">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold">
          {Icon && <Icon size={16} className="text-ink-muted" aria-hidden />}
          {title}
        </h2>
        {action}
      </div>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
