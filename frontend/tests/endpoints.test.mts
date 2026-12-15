// config/api.ts: each builder gives the same path the inline strings in lib/api.ts gave before. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENDPOINTS as E, apiUrl } from "../src/config/api";

test("paths keep the backend's trailing slashes and drop empty query values", () => {
  assert.equal(E.problems.list(), "/problems/");
  assert.equal(E.problems.list({ skip: "0", limit: "50", search: "two sum" }), "/problems/?skip=0&limit=50&search=two%20sum");
  assert.equal(E.attempts.list(), "/attempts/");
  assert.equal(E.sessionTimer, "/session-timer");
  assert.equal(E.attempts.list(7), "/attempts/?problem_id=7");
  assert.equal(E.attempts.mastery(), "/attempts/mastery");
  assert.equal(E.redo.list({ due_before: undefined, group: "", include_completed: false }), "/redo-queue/");
  assert.equal(
    E.redo.list({ group: "neetcode-150", include_completed: true, include_superseded: false, status: "done" }),
    "/redo-queue/?group=neetcode-150&include_completed=true&status=done",
  );
  assert.equal(E.images.upload, "/images/");
});

test("ids, dates and zones land where the backend reads them", () => {
  assert.equal(E.problems.review(4), "/problems/4/review");
  assert.equal(E.problems.review(4, 9), "/problems/4/review?attempt_id=9");
  assert.equal(E.attempts.lock(3, "2026-12-15"), "/attempts/lock?problem_id=3&today=2026-12-15");
  assert.equal(E.redo.complete(5, "2026-12-15"), "/redo-queue/5/complete?today=2026-12-15");
  assert.equal(E.redo.snooze(5), "/redo-queue/5/snooze");
  assert.equal(E.redo.snooze(5, 1), "/redo-queue/5/snooze?days=1");
  assert.equal(E.stats.activity("2026-01-01", "2026-12-31", "Europe/Brussels"), "/stats/activity?start=2026-01-01&end=2026-12-31&tz=Europe%2FBrussels");
  assert.equal(E.stats.patterns(), "/stats/patterns");
  assert.equal(E.problems.patterns(), "/problems/patterns");
  assert.equal(E.problems.patterns("blind-75"), "/problems/patterns?group=blind-75");
  assert.equal(E.problems.list({ pattern: "Heap / Priority Queue" }), "/problems/?pattern=Heap%20%2F%20Priority%20Queue");
  assert.equal(E.problems.sourcePage("leetcode", "two-sum"), "/problems/source-page?source=leetcode&slug=two-sum");
  assert.equal(E.toolbox.run("a b"), "/toolbox/topics/a%20b/run");
});

test("apiUrl puts the same-origin base in front", () => {
  assert.equal(apiUrl(E.account.export), "/api/account/export");
  assert.equal(apiUrl(E.images.one(12)), "/api/images/12");
});
