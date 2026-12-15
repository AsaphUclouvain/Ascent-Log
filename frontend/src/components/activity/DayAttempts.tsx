"use client";
import Link from "next/link";
import type { Attempt } from "@/lib/api";
import TierBadge from "@/components/ui/TierBadge";
import { BoneText } from "@/components/ui/Skeleton";
import { problemsPath } from "@/lib/routes";
import { SECTION_SCROLL } from "@/components/ui/scrollArea";

function clock(ts?: string) {
  return ts ? new Date(ts).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : "";
}

/** The attempts logged on one day, newest first; undefined while they load. */
export default function DayAttempts({ attempts }: { attempts?: Attempt[] }) {
  if (!attempts) {
    return <div className="py-3"><BoneText className="mx-auto w-20 text-[12px]" /></div>;
  }
  if (attempts.length === 0) {
    return <p className="py-3 text-center text-[12px] text-ink-faint">No ascents</p>;
  }
  return (
    <ul className={`divide-y divide-line/70 ${SECTION_SCROLL}`}>
      {attempts.map((a) => (
        <li key={a.id}>
          <Link href={problemsPath(a.problem_id)} className="flex items-center gap-2 py-2 hover:text-accent">
            <span className="w-11 shrink-0 text-[11px] tabular-nums text-ink-muted">{clock(a.attempted_at)}</span>
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{a.problem_title || `Problem #${a.problem_id}`}</span>
            {a.outcome === "solved" ? (
              <TierBadge tier={a.tier_reached} size="xs" />
            ) : (
              <span title={a.outcome === "gave_up" ? "Gave up" : "Unresolved"} className="inline-flex min-w-[28px] justify-center rounded-md border border-line px-1.5 text-[11px] leading-[18px] text-ink-muted">
                –
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
