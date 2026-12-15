// lib/mastery.ts: how a weight is written. It is out of 100; 80 is the mastery line, not the end. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { MASTERY_THRESHOLD, WEIGHT_SCALE, clampWeight, weightLabel, weightPhrase } from "../src/lib/mastery";

test("a weight is shown out of 100, never out of the mastery line", () => {
  assert.equal(WEIGHT_SCALE, 100);
  assert.equal(weightLabel(60, false), "60 / 100");
  assert.equal(weightLabel(79.6, false), "80 / 100");
  assert.ok(!weightLabel(60, false).includes(`/ ${MASTERY_THRESHOLD}`));
});

test("a mastered weight keeps its number beside the status", () => {
  assert.equal(weightLabel(84, true), "84 / 100 · mastered");
  assert.equal(weightLabel(100, true), "100 / 100 · mastered");
});

test("the done screen's phrase is out of 100", () => {
  assert.equal(weightPhrase(60), "mastery 60 of 100");
  assert.equal(weightPhrase(84.4), "mastery 84 of 100");
});

test("the mastery line stays at 80 on the 0-100 bar", () => {
  assert.equal(MASTERY_THRESHOLD, 80);
  // The meter places its tick at `left: threshold%` of a bar that is WEIGHT_SCALE wide.
  assert.equal((MASTERY_THRESHOLD / WEIGHT_SCALE) * 100, 80);
  assert.equal(clampWeight(-5), 0);
  assert.equal(clampWeight(130), 100);
});
