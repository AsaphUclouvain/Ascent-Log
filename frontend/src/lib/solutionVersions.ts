/**
 * Solution versions. Every logged attempt keeps its own solution (brute force,
 * optimized explanation, code and walkthrough links). A redo's editors start from
 * the problem's latest version, so the user edits it instead of retyping it; the
 * attempt they log becomes the next version and records which one it started from.
 */
import type { CodeLink } from "./codeLinks";

/** One saved version, as GET /attempts/latest-solution returns it. */
export type SolutionVersion = {
  attempt_id: number;
  /** The problem's attempts counted from the oldest (1), as on the review page. */
  number: number;
  attempted_at?: string | null;
  brute_force_notes?: string | null;
  optimized_approach_notes?: string | null;
  code_submission?: string | null;
  code_links: CodeLink[];
};

export type SolutionText = { brute: string; optimized: string; code: string };

/** The version the session's editors started from, kept in the draft. */
export type SolutionBase = {
  attemptId: number;
  problemId: number;
  number: number;
  attemptedAt: string | null;
  /** The text as it was loaded: tells an untouched copy from the user's edits. */
  loaded: SolutionText;
};

/** The draft fields this module reads and writes. */
export type VersionDraft = SolutionText & {
  codeLinks: CodeLink[];
  base: SolutionBase | null;
  /** The problem whose starting version was already settled (loaded, or kept blank). */
  settledFor: number | null;
};

const BLANK: SolutionText & { codeLinks: CodeLink[] } = { brute: "", optimized: "", code: "", codeLinks: [] };

export const isBlank = (t: SolutionText) => !t.brute.trim() && !t.optimized.trim() && !t.code.trim();
export const sameText = (a: SolutionText, b: SolutionText) =>
  a.brute === b.brute && a.optimized === b.optimized && a.code === b.code;

/** True when the editors hold the loaded version exactly as it came. */
export const untouched = (d: VersionDraft) => !!d.base && sameText(d, d.base.loaded);

/** The editors filled with a version, and the draft remembering where they came from. */
export function loadVersion(problemId: number, v: SolutionVersion): Partial<VersionDraft> {
  const loaded = {
    brute: v.brute_force_notes ?? "",
    optimized: v.optimized_approach_notes ?? "",
    code: v.code_submission ?? "",
  };
  return {
    ...loaded,
    // The links belong to this text, so they come along; editing moves them with their words.
    codeLinks: v.code_links ?? [],
    base: { attemptId: v.attempt_id, problemId, number: v.number, attemptedAt: v.attempted_at ?? null, loaded },
    settledFor: problemId,
  };
}

/** Empty editors ("Start blank"); the problem stays settled so nothing refills them. */
export function blankVersion(problemId: number): Partial<VersionDraft> {
  return { ...BLANK, base: null, settledFor: problemId };
}

/**
 * What the draft becomes when `problemId` is open and its latest version is known
 * (`undefined` while it loads; `null` when the problem has none). Runs once per
 * problem: a draft already settled for it is left alone, so a reload or a
 * "Start blank" is never undone.
 *
 * - Editors that are empty, or that hold another problem's version untouched,
 *   take this problem's latest version (or empty out when it has none).
 * - Editors holding text the user typed or edited are never overwritten: the
 *   session offers to load the version instead.
 */
export function settleVersion(
  d: VersionDraft,
  problemId: number,
  latest: SolutionVersion | null | undefined
): Partial<VersionDraft> | null {
  if (latest === undefined || d.settledFor === problemId) return null;
  const replaceable = isBlank(d) || (untouched(d) && d.base!.problemId !== problemId);
  if (!replaceable) return { base: null, settledFor: problemId };
  if (!latest) return blankVersion(problemId);
  return loadVersion(problemId, latest);
}

/** The attempt id to log as `based_on_attempt_id`: only a version of this problem. */
export function basedOn(d: VersionDraft, problemId: number): number | null {
  return d.base && d.base.problemId === problemId ? d.base.attemptId : null;
}

// ---------- comparing two versions ----------

export type DiffLine = { kind: "same" | "added" | "removed"; text: string };

/** Inputs longer than this (in lines, multiplied) skip the table and show a plain replace. */
const MAX_DIFF_CELLS = 400_000;

/**
 * A line diff from `before` to `after` (longest common subsequence). Common
 * lines are "same"; at each change the removed lines come before the added ones.
 */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before ? before.split("\n") : [];
  const b = after ? after.split("\n") : [];
  if (a.length * b.length > MAX_DIFF_CELLS) {
    return [...a.map((text) => ({ kind: "removed" as const, text })), ...b.map((text) => ({ kind: "added" as const, text }))];
  }
  // lcs[i][j]: length of the longest common subsequence of a[i..] and b[j..].
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ kind: "same", text: a[i] });
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      out.push({ kind: "removed", text: a[i++] });
    } else {
      out.push({ kind: "added", text: b[j++] });
    }
  }
  while (i < a.length) out.push({ kind: "removed", text: a[i++] });
  while (j < b.length) out.push({ kind: "added", text: b[j++] });
  return out;
}

/** A diff line with its line number in the version before and the version after (null where it has none). */
export type NumberedDiffLine = DiffLine & { before: number | null; after: number | null };

/**
 * Numbers each diff line the way a side-by-side view does: an unchanged line
 * has both numbers, a removed line only its number before, an added line only
 * its number after.
 */
export function numberDiff(diff: DiffLine[]): NumberedDiffLine[] {
  let before = 0;
  let after = 0;
  return diff.map((l) => ({
    ...l,
    before: l.kind === "added" ? null : ++before,
    after: l.kind === "removed" ? null : ++after,
  }));
}

/** How many lines a diff adds and removes. */
export function diffCounts(diff: DiffLine[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const l of diff) {
    if (l.kind === "added") added++;
    else if (l.kind === "removed") removed++;
  }
  return { added, removed };
}
