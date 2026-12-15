"use client";
import { useMemo } from "react";
import type { Attempt } from "@/lib/api";
import { diffCounts, diffLines, numberDiff, type DiffLine } from "@/lib/solutionVersions";

const FIELDS = [
  { key: "optimized_approach_notes", label: "Optimized" },
  { key: "code_submission", label: "Code" },
  { key: "brute_force_notes", label: "Brute force" },
] as const;

const ROW: Record<DiffLine["kind"], string> = {
  same: "text-ink-muted",
  added: "bg-emerald-50 text-ink",
  removed: "bg-red-50 text-ink-muted",
};
const SIGN: Record<DiffLine["kind"], string> = { same: " ", added: "+", removed: "−" };

/**
 * What changed from one version (`before`) to the next (`after`), field by field,
 * as line diffs of the raw text. Unchanged fields collapse to one line.
 */
export function VersionChanges({ before, after, beforeNumber }: { before: Attempt; after: Attempt; beforeNumber: number }) {
  const diffs = useMemo(
    () =>
      FIELDS.map((f) => {
        const diff = diffLines(before[f.key] ?? "", after[f.key] ?? "");
        return { ...f, diff: numberDiff(diff), ...diffCounts(diff) };
      }),
    [before, after]
  );

  return (
    <div className="mt-4 space-y-4" data-testid="version-changes">
      <p className="text-[12px] text-ink-muted">
        Compared with version #{beforeNumber}. <span className="text-emerald-800">+ added</span>,{" "}
        <span className="text-red-700">− removed</span>.
      </p>
      {diffs.map(({ key, label, diff, added, removed }) => (
        <div key={key}>
          <h3 className="flex items-baseline gap-2 text-[13px] font-semibold">
            {label}
            <span className="text-[12px] font-normal text-ink-muted">
              {added || removed ? `+${added} −${removed}` : diff.length ? "no change" : "empty in both"}
            </span>
          </h3>
          {(added > 0 || removed > 0) && (
            <pre className="mt-1 max-h-[420px] overflow-auto rounded-md border border-line bg-paper py-1 font-mono text-[12px] leading-5">
              {diff.map((l, i) => (
                <div key={i} className={`flex px-2 ${ROW[l.kind]}`}>
                  {/* Line numbers in version #before and in this version; not selectable, so a copy is just the text. */}
                  <span aria-hidden className="w-8 shrink-0 select-none pr-2 text-right text-ink-muted" data-testid="diff-line-before">{l.before ?? ""}</span>
                  <span aria-hidden className="w-8 shrink-0 select-none pr-2 text-right text-ink-muted" data-testid="diff-line-after">{l.after ?? ""}</span>
                  <span aria-hidden className="w-4 shrink-0 select-none">{SIGN[l.kind]}</span>
                  <span className={`whitespace-pre-wrap break-words ${l.kind === "removed" ? "line-through decoration-red-300" : ""}`}>{l.text || " "}</span>
                </div>
              ))}
            </pre>
          )}
        </div>
      ))}
    </div>
  );
}
