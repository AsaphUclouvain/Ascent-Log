"use client";
import Link from "next/link";
import { History } from "lucide-react";
import { dayOf, shortDate } from "@/lib/dates";
import { problemReviewPath } from "@/lib/routes";
import type { SolutionBase, SolutionVersion } from "@/lib/solutionVersions";

const BUTTON = "shrink-0 rounded px-1.5 py-0.5 font-medium text-accent hover:bg-accent/10";

const when = (iso?: string | null) => (iso ? ` · ${shortDate(dayOf(iso))}` : "");

/**
 * One line under the approach tabs: which saved version the editors started from,
 * with "Start blank"; or, when the editors hold your own text, an offer to load
 * the latest version. Nothing when the problem has no saved version.
 */
export function VersionNotice({
  problemId,
  base,
  latest,
  onLoad,
  onBlank,
}: {
  problemId: number;
  base: SolutionBase | null;
  latest: SolutionVersion | null;
  onLoad: () => void;
  onBlank: () => void;
}) {
  const fromHere = base && base.problemId === problemId ? base : null;
  if (!fromHere && !latest) return null;
  return (
    <div data-testid="version-notice" className="flex flex-wrap items-center gap-x-2 gap-y-0.5 border-b border-line px-3 py-1 text-[12px] text-ink-muted">
      <History size={13} aria-hidden className="shrink-0" />
      {fromHere ? (
        <>
          <span className="min-w-0" title="Logging saves your edits as a new version; this one stays as it was.">
            Started from attempt #{fromHere.number}
            {when(fromHere.attemptedAt)}
          </span>
          <span className="ml-auto flex items-center gap-1">
            <button type="button" onClick={onBlank} className={BUTTON} data-testid="version-blank">
              Start blank
            </button>
            <Link href={problemReviewPath(problemId)} className={BUTTON}>
              Versions
            </Link>
          </span>
        </>
      ) : (
        <>
          <span className="min-w-0">
            Your solution from attempt #{latest!.number}
            {when(latest!.attempted_at)} is saved
          </span>
          <span className="ml-auto">
            <button type="button" onClick={onLoad} className={BUTTON} data-testid="version-load">
              Start from it
            </button>
          </span>
        </>
      )}
    </div>
  );
}
