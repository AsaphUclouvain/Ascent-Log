import { test } from "node:test";
import assert from "node:assert/strict";
import {
  basedOn,
  diffCounts,
  diffLines,
  numberDiff,
  settleVersion,
  type SolutionVersion,
  type VersionDraft,
} from "../src/lib/solutionVersions.ts";

const empty: VersionDraft = { brute: "", optimized: "", code: "", codeLinks: [], base: null, settledFor: null };
const link = { start: 0, end: 5, quote: "Use a", lines: [1] };
const v2: SolutionVersion = {
  attempt_id: 42,
  number: 2,
  attempted_at: "2026-12-10T10:00:00Z",
  brute_force_notes: "try all pairs",
  optimized_approach_notes: "Use a set",
  code_submission: "seen = set()",
  code_links: [link],
};
const apply = (d: VersionDraft, p: Partial<VersionDraft> | null) => ({ ...d, ...(p ?? {}) });

test("waits while the latest version loads", () => {
  assert.equal(settleVersion(empty, 7, undefined), null);
});

test("empty editors start from the latest version, links included", () => {
  const d = apply(empty, settleVersion(empty, 7, v2));
  assert.equal(d.optimized, "Use a set");
  assert.equal(d.code, "seen = set()");
  assert.equal(d.brute, "try all pairs");
  assert.deepEqual(d.codeLinks, [link]);
  assert.equal(d.base?.attemptId, 42);
  assert.equal(d.settledFor, 7);
  assert.equal(basedOn(d, 7), 42);
});

test("a first attempt stays blank and has no base", () => {
  const d = apply(empty, settleVersion(empty, 7, null));
  assert.equal(d.optimized, "");
  assert.equal(d.settledFor, 7);
  assert.equal(basedOn(d, 7), null);
});

test("runs once per problem: a reload or Start blank is not undone", () => {
  const loaded = apply(empty, settleVersion(empty, 7, v2));
  const edited = { ...loaded, code: "seen = {}" };
  assert.equal(settleVersion(edited, 7, v2), null);
  const blank = { ...empty, settledFor: 7 };
  assert.equal(settleVersion(blank, 7, v2), null);
});

test("typed text is never overwritten", () => {
  const typed = { ...empty, code: "my own code" };
  const d = apply(typed, settleVersion(typed, 7, v2));
  assert.equal(d.code, "my own code");
  assert.equal(d.base, null);
  assert.equal(d.settledFor, 7);
});

test("switching problems swaps an untouched version, keeps an edited one", () => {
  const onSeven = apply(empty, settleVersion(empty, 7, v2));
  const other: SolutionVersion = { ...v2, attempt_id: 99, number: 1, code_submission: "other", code_links: [] };
  const swapped = apply(onSeven, settleVersion(onSeven, 8, other));
  assert.equal(swapped.code, "other");
  assert.equal(basedOn(swapped, 8), 99);

  const edited = { ...onSeven, code: "changed" };
  const kept = apply(edited, settleVersion(edited, 8, other));
  assert.equal(kept.code, "changed");
  assert.equal(basedOn(kept, 8), null);
  // A base from another problem is never logged against this one.
  assert.equal(basedOn(onSeven, 8), null);
});

test("untouched version on a problem with no saved solution clears out", () => {
  const onSeven = apply(empty, settleVersion(empty, 7, v2));
  const d = apply(onSeven, settleVersion(onSeven, 8, null));
  assert.equal(d.code, "");
  assert.deepEqual(d.codeLinks, []);
});

test("line diff keeps common lines and marks changes", () => {
  const diff = diffLines("a\nb\nc", "a\nB\nc\nd");
  assert.deepEqual(diff, [
    { kind: "same", text: "a" },
    { kind: "removed", text: "b" },
    { kind: "added", text: "B" },
    { kind: "same", text: "c" },
    { kind: "added", text: "d" },
  ]);
  assert.deepEqual(diffCounts(diff), { added: 2, removed: 1 });
});

test("line diff edge cases", () => {
  assert.deepEqual(diffLines("", ""), []);
  assert.deepEqual(diffLines("", "x"), [{ kind: "added", text: "x" }]);
  assert.deepEqual(diffLines("x", ""), [{ kind: "removed", text: "x" }]);
  assert.deepEqual(diffCounts(diffLines("same\ntext", "same\ntext")), { added: 0, removed: 0 });
});

test("numberDiff gives each line its number before and after", () => {
  const numbered = numberDiff(diffLines("a\nb\nc", "a\nx\nc\nd"));
  assert.deepEqual(
    numbered.map((l) => [l.kind, l.text, l.before, l.after]),
    [
      ["same", "a", 1, 1],
      ["removed", "b", 2, null],
      ["added", "x", null, 2],
      ["same", "c", 3, 3],
      ["added", "d", null, 4],
    ],
  );
});
