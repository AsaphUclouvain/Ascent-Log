// The quick sketch's model: snapping cells into arrays, lines, sizes, export and drafts. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CELL, EMPTY_SKETCH, NODE_R, addCell, addNode, appendCell, bounds, clampRadius, connect, edgeAt, edgeEnds,
  exportSvg, minRadius, parseSketch, removeItem, shapeAt, snapCell, updateShape, type Sketch,
} from "../src/lib/sketch";

function cells(...xs: number[]): Sketch {
  return { shapes: xs.map((x, i) => ({ id: `c${i}`, kind: "cell" as const, x, y: 100, label: String(i), mark: false })), edges: [] };
}

test("a cell dropped near another snaps flush to its side", () => {
  const s = cells(100);
  assert.deepEqual(snapCell(s, 100 + CELL + 10, 104), { x: 100 + CELL, y: 100 });
  assert.deepEqual(snapCell(s, 100 - CELL - 5, 97), { x: 100 - CELL, y: 100 });
  assert.deepEqual(snapCell(s, 103, 100 + CELL + 8), { x: 100, y: 100 + CELL });
});

test("a cell dropped far away stays where it was dropped", () => {
  assert.deepEqual(snapCell(cells(100), 300.4, 300.6), { x: 300, y: 301 });
});

test("a cell never snaps onto a taken slot, and ignores itself while dragged", () => {
  const s = cells(100, 100 + CELL);
  // Right of c0 is taken by c1, so it goes right of c1 when that is nearer, or stays.
  assert.deepEqual(snapCell(s, 100 + CELL * 2 - 6, 100), { x: 100 + CELL * 2, y: 100 });
  // Dragging c1 itself: its old slot right of c0 is free for it.
  assert.deepEqual(snapCell(s, 100 + CELL + 5, 100, "c1"), { x: 100 + CELL, y: 100 });
});

test("addCell centres on the tap and joins a nearby array", () => {
  const { sketch, cell } = addCell(cells(100), 100 + CELL + CELL / 2 + 6, 100 + CELL / 2);
  assert.equal(cell.x, 100 + CELL);
  assert.equal(cell.y, 100);
  assert.equal(sketch.shapes.length, 2);
});

test("appendCell adds at the end of the row, past existing cells", () => {
  const { sketch, cell } = appendCell(cells(100, 100 + CELL, 100 + CELL * 2), "c0");
  assert.ok(cell);
  assert.equal(cell.x, 100 + CELL * 3);
  assert.equal(sketch.shapes.length, 4);
  assert.equal(appendCell(sketch, "nope").cell, null);
});

test("nodes grow to fit their label and resize within limits", () => {
  const { sketch, node } = addNode(EMPTY_SKETCH, 50, 50);
  assert.equal(node.r, NODE_R);
  const long = updateShape(sketch, node.id, { label: "10, 20, 30, 40" });
  const grown = long.shapes[0];
  assert.ok(grown.kind === "node" && grown.r === minRadius("10, 20, 30, 40") && grown.r > NODE_R);
  assert.equal(clampRadius(2, ""), 14);
  assert.equal(clampRadius(500, ""), 90);
  assert.equal(clampRadius(30, "123456789012"), minRadius("123456789012"));
});

test("connect joins two shapes once, never a shape to itself", () => {
  let s = addNode(EMPTY_SKETCH, 50, 50).sketch;
  s = addNode(s, 150, 50).sketch;
  const [a, b] = s.shapes;
  const first = connect(s, a.id, b.id);
  assert.ok(first.edge);
  assert.equal(connect(first.sketch, b.id, a.id).edge, null);
  assert.equal(connect(first.sketch, a.id, a.id).edge, null);
});

test("a line ends on the outlines, and removing a shape removes its lines", () => {
  let s = addNode(EMPTY_SKETCH, 50, 50).sketch;
  s = addNode(s, 150, 50).sketch;
  const [a, b] = s.shapes;
  const { sketch, edge } = connect(s, a.id, b.id);
  const ends = edgeEnds(sketch, edge!);
  assert.deepEqual(ends, { a: { x: 50 + NODE_R, y: 50 }, b: { x: 150 - NODE_R, y: 50 } });
  assert.equal(edgeAt(sketch, 100, 53)?.id, edge!.id);
  assert.equal(edgeAt(sketch, 100, 70), null);
  const after = removeItem(sketch, a.id);
  assert.equal(after.shapes.length, 1);
  assert.equal(after.edges.length, 0);
});

test("a line into a cell stops at the square's side", () => {
  let s: Sketch = cells(100);
  s = addNode(s, 122, 20).sketch; // straight above the cell's centre (122, 122)
  const node = s.shapes[1];
  const { sketch, edge } = connect(s, node.id, "c0");
  assert.deepEqual(edgeEnds(sketch, edge!), { a: { x: 122, y: 20 + NODE_R }, b: { x: 122, y: 100 } });
});

test("shapeAt finds the top-most shape, with extra reach for fingers", () => {
  let s = addNode(EMPTY_SKETCH, 50, 50).sketch;
  s = addNode(s, 60, 50).sketch;
  assert.equal(shapeAt(s, 55, 50)?.id, s.shapes[1].id);
  // Left of the first node, out of the second one's reach.
  assert.equal(shapeAt(s, 50 - NODE_R - 3, 50), null);
  assert.equal(shapeAt(s, 50 - NODE_R - 3, 50, 8)?.id, s.shapes[0].id);
});

test("export crops to the drawing with a margin and escapes labels", () => {
  let s = addNode(EMPTY_SKETCH, 100, 100).sketch;
  s = updateShape(s, s.shapes[0].id, { label: "<b>&" });
  const out = exportSvg(s)!;
  assert.equal(out.width, NODE_R * 2 + 32);
  assert.equal(out.height, NODE_R * 2 + 32);
  assert.match(out.svg, /viewBox="60 60 80 80"/);
  assert.match(out.svg, /&lt;b&gt;&amp;/);
  assert.doesNotMatch(out.svg, /<b>/);
  assert.equal(exportSvg(EMPTY_SKETCH), null);
  assert.deepEqual(bounds(cells(10, 10 + CELL)), { x: 10, y: 100, width: CELL * 2, height: CELL });
});

test("a stored draft is read back, and broken parts are dropped", () => {
  const s = connect(cells(100, 144), "c0", "c1").sketch;
  assert.deepEqual(parseSketch(JSON.stringify(s)), s);
  assert.deepEqual(parseSketch("not json"), EMPTY_SKETCH);
  assert.deepEqual(parseSketch(null), EMPTY_SKETCH);
  const broken = { shapes: [{ id: "x", kind: "node", x: 1, y: 1, label: "" }, s.shapes[0]], edges: [{ id: "e", from: "c0", to: "gone" }] };
  assert.deepEqual(parseSketch(JSON.stringify(broken)), { shapes: [s.shapes[0]], edges: [] });
});
