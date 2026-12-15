// lib/mastery.ts previewAttempt: the "Final submission" button must agree with
// what the backend saves (decisions 74 and 75). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { previewAttempt } from "../src/lib/mastery";

const round = (n: number) => Math.round(n * 100) / 100;

test("3 days late on the user's own calendar: 79.62, Log ascent (backend: 79.6, not mastered)", () => {
  // Unaided on Nov 11 in Brussels, redo due Nov 25, pattern only on Nov 28.
  const p = previewAttempt({ before: 60, wasMastered: false, outcome: "solved", tier: 1, dueDate: "2026-11-25", today: "2026-11-28" });
  assert.equal(round(p.weight), 79.62);
  assert.equal(p.mastered, false);
});

test("4 days late: 80.16, Final submission (backend: 80.2, just mastered)", () => {
  const p = previewAttempt({ before: 60, wasMastered: false, outcome: "solved", tier: 1, dueDate: "2026-11-25", today: "2026-11-29" });
  assert.equal(round(p.weight), 80.16);
  assert.equal(p.completesMastery, true);
});

test("no open redo (closed with Mark done): no bonus, 78, like the backend", () => {
  const p = previewAttempt({ before: 60, wasMastered: false, outcome: "solved", tier: 1, dueDate: null, today: "2026-12-15" });
  assert.equal(p.weight, 78);
  assert.equal(p.mastered, false);
});

test("the bonus stops at 1.2 and never applies to a full solution", () => {
  assert.equal(round(previewAttempt({ before: 60, wasMastered: false, outcome: "solved", tier: 1, dueDate: "2026-10-01", today: "2026-12-15" }).weight), 81.6);
  assert.equal(previewAttempt({ before: 60, wasMastered: false, outcome: "solved", tier: 4, dueDate: "2026-10-01", today: "2026-12-15" }).weight, 64);
});
