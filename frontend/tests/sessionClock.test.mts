// lib/sessionClock.ts: what the session page shows from the server's clock (decision 87). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { STOPPED, shownClock } from "../src/lib/sessionClock.ts";

const AT = 1_765_800_000_000; // when the snapshot arrived (device ms)
const snap = (phase: "idle" | "intake" | "solve", intake: number, solve: number, problem_id = 7) => ({
  problem_id,
  phase,
  intake_seconds: intake,
  solve_seconds: solve,
});

test("a running phase goes on from the server's seconds, however long since they arrived", () => {
  assert.deepEqual(shownClock(snap("intake", 12.4, 0), 7, AT, AT), { phase: "intake", intakeSec: 12, solveSec: 0 });
  // 25 minutes on LeetCode with no redraw at all (a throttled background tab): the next one is right.
  assert.deepEqual(shownClock(snap("solve", 200, 30), 7, AT, AT + 25 * 60_000), { phase: "solve", intakeSec: 200, solveSec: 1530 });
});

test("a paused clock does not move", () => {
  assert.deepEqual(shownClock(snap("idle", 90, 300), 7, AT, AT + 3_600_000), { phase: "idle", intakeSec: 90, solveSec: 300 });
});

test("another problem's clock, or none, shows 0:00 paused", () => {
  assert.deepEqual(shownClock(snap("solve", 50, 50, 8), 7, AT, AT + 1000), STOPPED);
  assert.deepEqual(shownClock(null, 7, AT, AT), STOPPED);
  assert.deepEqual(shownClock(snap("solve", 50, 50), null, AT, AT), STOPPED);
});

test("a device clock set back takes no time away", () => {
  assert.deepEqual(shownClock(snap("intake", 40, 0), 7, AT, AT - 60_000), { phase: "intake", intakeSec: 40, solveSec: 0 });
});
