"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/patterns", label: "Mastery map" },
  { href: "/calibration", label: "Calibration" },
];

/** Sub-navigation shared by the two Insights pages. */
export default function InsightsTabs({ right }: { right?: React.ReactNode }) {
  const path = usePathname();
  return (
    <div className="flex items-end gap-1 border-b border-line">
      {TABS.map((t) => {
        const active = path === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`relative px-3 py-2 text-[15px] ${active ? "text-ink font-semibold" : "text-ink-muted hover:text-ink"}`}
          >
            {t.label}
            {active && <span className="absolute left-2 right-2 -bottom-px h-[2px] bg-accent" />}
          </Link>
        );
      })}
      {right && <div className="ml-auto pb-1.5">{right}</div>}
    </div>
  );
}
