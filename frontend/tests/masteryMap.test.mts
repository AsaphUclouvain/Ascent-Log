// lib/masteryMap.ts: the pattern list's progress number. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { masteryPercent } from "../src/lib/masteryMap";
import type { PatternStat } from "../src/lib/api";

const stat = (o: Partial<PatternStat>): PatternStat => ({ pattern: "P", total_attempts: 0, tier_0_1_rate: 0, ...o }) as PatternStat;

test("a first partial solve moves the bar", () => {
  // 10 problems, one at 60 of 80: 0.75 of a problem = 7%.
  assert.equal(masteryPercent(stat({ map_count: 10, mastered_count: 0, map_progress: 0.75 })), 7);
  assert.equal(masteryPercent(stat({ map_count: 10, mastered_count: 0, map_progress: 0 })), 0);
});

test("the bar stops at 99 until the outer ring is reached", () => {
  assert.equal(masteryPercent(stat({ map_count: 1, map_progress: 0.9 })), 90);
  assert.equal(masteryPercent(stat({ map_count: 2, map_progress: 1.99 })), 99);
  assert.equal(masteryPercent(stat({ map_count: 2, map_progress: 2, at_ceiling: true })), 100);
});

test("never below the last passed ring, and old answers without map_progress still work", () => {
  const rings = [{ index: 1, percent: 5, problems: 2 }, { index: 2, percent: 10, problems: 4 }];
  assert.equal(masteryPercent(stat({ map_count: 40, map_progress: 1.5, ring_index: 2, rings })), 10);
  assert.equal(masteryPercent(stat({ map_count: 10, mastered_count: 3 })), 30);
  assert.equal(masteryPercent(stat({ map_count: 0 })), 0);
});
