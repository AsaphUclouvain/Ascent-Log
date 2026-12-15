// A dragged line end joining a shape near it (lib/sketch/bind). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { JOIN_REACH, JOIN_REACH_TOUCH, distanceToShape, joinTargetAt, type Sketch } from "../src/lib/sketch";

const sketch: Sketch = {
  shapes: [
    { id: "n", kind: "node", x: 100, y: 100, r: 24, label: "1" },
    { id: "c", kind: "cell", x: 200, y: 76, label: "5" }, // 44 px square: x 200-244, y 76-120
    { id: "top", kind: "node", x: 110, y: 100, r: 24, label: "2" }, // overlaps n, drawn above it
  ],
  edges: [],
};

test("distance to a shape is measured to its outline, 0 inside", () => {
  const node = sketch.shapes[0];
  assert.equal(distanceToShape(node, { x: 100, y: 100 }), 0);
  assert.equal(distanceToShape(node, { x: 100, y: 134 }), 10);
  const cell = sketch.shapes[1];
  assert.equal(distanceToShape(cell, { x: 220, y: 90 }), 0);
  assert.equal(distanceToShape(cell, { x: 254, y: 98 }), 10);
  assert.equal(distanceToShape(cell, { x: 247, y: 124 }), 5); // corner: 3-4-5
});

test("an end near a shape joins it; further than the reach it stays free", () => {
  const lone: Sketch = { shapes: [sketch.shapes[1]], edges: [] };
  assert.equal(joinTargetAt(lone, { x: 244 + JOIN_REACH - 1, y: 98 })?.id, "c");
  assert.equal(joinTargetAt(lone, { x: 244 + JOIN_REACH + 1, y: 98 }), null);
  // A finger reaches further.
  assert.equal(joinTargetAt(lone, { x: 244 + JOIN_REACH + 4, y: 98 }, JOIN_REACH_TOUCH)?.id, "c");
});

test("a shape under the end wins over a nearer outline, the top-most first", () => {
  assert.equal(joinTargetAt(sketch, { x: 105, y: 100 })?.id, "top");
  // Between n and c, outside both: the nearer one.
  const between: Sketch = { shapes: [sketch.shapes[0], sketch.shapes[1]], edges: [] };
  assert.equal(joinTargetAt(between, { x: 190, y: 98 }, 30)?.id, "c");
  assert.equal(joinTargetAt(between, { x: 130, y: 100 }, 30)?.id, "n");
});

test("the line's other end is skipped, so a line never joins a shape to itself", () => {
  const lone: Sketch = { shapes: [sketch.shapes[0]], edges: [] };
  assert.equal(joinTargetAt(lone, { x: 100, y: 100 }, JOIN_REACH, ["n"]), null);
  assert.equal(joinTargetAt(sketch, { x: 105, y: 100 }, JOIN_REACH, ["top"])?.id, "n");
});
