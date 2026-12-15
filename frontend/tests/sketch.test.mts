// The quick sketch's model: snapping cells into arrays, lines, sizes, export and drafts. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CELL, CELL_MIN, COLORS, COLOR_KEYS, EMPTY_SKETCH, GRID, INDEX_GAP, NODE_R, addCell, addNode, addTable, addText, appendCell, bounds,
  clampRadius, colorItems, connect, copyItems, drawingMarkup, edgeAt, edgeEnds, exportSvg, GROUP_PAD, groupFrame, insideGroup, itemsInBox, minRadius, moveItems,
  parseSketch, pasteItems, removeItems, reorderShapes, resizeTable, scaleItems, setTableCell, shapeAt, snapCell, snapToGrid,
  tableCellAt, tintTableCell, updateEdges, updateShape, addLine, setLineEnd, movableIds, selectionBox, segmentTouchesBox,
  type Sketch,
} from "../src/lib/sketch";

function cells(...xs: number[]): Sketch {
  return { shapes: xs.map((x, i) => ({ id: `c${i}`, kind: "cell" as const, x, y: 100, label: String(i) })), edges: [] };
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
  assert.deepEqual(snapCell(s, 100 + CELL + 5, 100, CELL, "c1"), { x: 100 + CELL, y: 100 });
});

test("addCell centres on the tap and joins a nearby array", () => {
  const { sketch, shape: cell } = addCell(cells(100), 100 + CELL + CELL / 2 + 6, 100 + CELL / 2);
  assert.equal(cell.x, 100 + CELL);
  assert.equal(cell.y, 100);
  assert.equal(sketch.shapes.length, 2);
});

test("appendCell adds at the end of the row, past existing cells", () => {
  const { sketch, shape: cell } = appendCell(cells(100, 100 + CELL, 100 + CELL * 2), "c0");
  assert.ok(cell);
  assert.equal(cell.x, 100 + CELL * 3);
  assert.equal(sketch.shapes.length, 4);
  assert.equal(appendCell(sketch, "nope").shape, null);
});

test("nodes grow to fit their label and resize within limits", () => {
  const { sketch, shape: node } = addNode(EMPTY_SKETCH, 50, 50);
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
  const after = removeItems(sketch, [a.id]);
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
  assert.deepEqual(bounds(cells(10, 10 + CELL)), { x: 10, y: 100, w: CELL * 2, h: CELL });
});

test("a stored draft is read back, and broken parts are dropped", () => {
  const s = connect(cells(100, 144), "c0", "c1").sketch;
  assert.deepEqual(parseSketch(JSON.stringify(s)), s);
  assert.deepEqual(parseSketch("not json"), EMPTY_SKETCH);
  assert.deepEqual(parseSketch(null), EMPTY_SKETCH);
  const broken = { shapes: [{ id: "x", kind: "node", x: 1, y: 1, label: "" }, s.shapes[0]], edges: [{ id: "e", from: "c0", to: "gone" }] };
  assert.deepEqual(parseSketch(JSON.stringify(broken)), { shapes: [s.shapes[0]], edges: [] });
});

test("a stored line keeps a known arrowhead; an unknown one falls back to the old arrow flag", () => {
  const s = connect(cells(100, 144), "c0", "c1").sketch;
  const withEdge = (edge: Record<string, unknown>) => parseSketch(JSON.stringify({ ...s, edges: [{ ...s.edges[0], head: undefined, ...edge }] })).edges[0].head;
  assert.equal(withEdge({ head: "both" }), "both");
  assert.equal(withEdge({ head: "start" }), "start");
  assert.equal(withEdge({ head: "sideways" }), "none");
  assert.equal(withEdge({ head: "sideways", arrow: true }), "end");
  assert.equal(withEdge({ arrow: true }), "end");
});

// ---------- selection, group edits, arrows, colours, tables, layers ----------

function tree(): Sketch {
  // A root with two children, joined by lines.
  let s = addNode(EMPTY_SKETCH, 200, 60).sketch;
  s = addNode(s, 140, 160).sketch;
  s = addNode(s, 260, 160).sketch;
  const [r, a, b] = s.shapes;
  s = connect(s, r.id, a.id).sketch;
  return connect(s, r.id, b.id).sketch;
}

test("an area selection takes the shapes it touches and the lines between them", () => {
  const s = tree();
  const [r, a, b] = s.shapes;
  // Only the two children: no line has both its ends inside.
  assert.deepEqual(itemsInBox(s, { x: 100, y: 140, w: 200, h: 40 }), [a.id, b.id]);
  // The whole tree: three shapes and both lines.
  assert.equal(itemsInBox(s, { x: 0, y: 0, w: 400, h: 300 }).length, 5);
  // Touching the edge of a circle is enough.
  assert.deepEqual(itemsInBox(s, { x: 200 + NODE_R - 2, y: 50, w: 10, h: 10 }), [r.id]);
  assert.deepEqual(itemsInBox(s, { x: 0, y: 260, w: 400, h: 20 }), []);
  void b;
});

test("moving a group keeps relative positions, and lines follow", () => {
  const s = tree();
  const ids = s.shapes.map((x) => x.id);
  const moved = moveItems(s, ids, 30, -10);
  moved.shapes.forEach((m, i) => { assert.equal(m.x, s.shapes[i].x + 30); assert.equal(m.y, s.shapes[i].y - 10); });
  const before = edgeEnds(s, s.edges[0])!;
  const after = edgeEnds(moved, moved.edges[0])!;
  assert.deepEqual(after.a, { x: before.a.x + 30, y: before.a.y - 10 });
  assert.equal(moveItems(s, ids, 0, 0), s);
});

test("deleting a selection removes its shapes, their lines and selected lines", () => {
  const s = tree();
  const [r, a] = s.shapes;
  const out = removeItems(s, [a.id]);
  assert.equal(out.shapes.length, 2);
  assert.equal(out.edges.length, 1);
  assert.deepEqual(removeItems(s, [s.edges[1].id]).edges.map((e) => e.id), [s.edges[0].id]);
  assert.deepEqual(removeItems(s, [r.id, ...s.shapes.map((x) => x.id)]), EMPTY_SKETCH);
});

test("scaling a group scales positions and sizes from the corner, within limits", () => {
  const s = { shapes: [...cells(100, 100 + CELL).shapes, ...addNode(EMPTY_SKETCH, 300, 122).sketch.shapes], edges: [] };
  const ids = s.shapes.map((x) => x.id);
  const big = scaleItems(s, ids, { x: 100, y: 100 }, 2);
  const [c0, c1, n] = big.shapes;
  assert.ok(c0.kind === "cell" && c1.kind === "cell" && n.kind === "node");
  assert.equal(c0.size, CELL * 2);
  // Still joined into an array: the second cell starts where the first ends.
  assert.equal(c1.x, c0.x + CELL * 2);
  assert.equal(n.x, 500);
  assert.equal(n.r, NODE_R * 2);
  const tiny = scaleItems(s, ids, { x: 100, y: 100 }, 0.01).shapes;
  assert.ok(tiny[0].kind === "cell" && tiny[0].size === CELL_MIN);
  assert.ok(tiny[2].kind === "node" && tiny[2].r === 14);
});

test("copy keeps lines between copied shapes, and paste gives new ids", () => {
  const s = tree();
  const [r, a] = s.shapes;
  const part = copyItems(s, [r.id, a.id]);
  assert.equal(part.shapes.length, 2);
  assert.equal(part.edges.length, 1);
  const { sketch, ids } = pasteItems(s, part, 24, 24);
  assert.equal(sketch.shapes.length, 5);
  assert.equal(sketch.edges.length, 3);
  assert.equal(ids.length, 3);
  const pasted = sketch.shapes.slice(3);
  assert.ok(pasted.every((p) => !s.shapes.some((o) => o.id === p.id)));
  assert.equal(pasted[0].x, r.x + 24);
  const newEdge = sketch.edges[2];
  assert.deepEqual([newEdge.from, newEdge.to], [pasted[0].id, pasted[1].id]);
});

test("arrowheads: a one-way arrow may get one back, which sits beside it", () => {
  let s = addNode(EMPTY_SKETCH, 50, 50).sketch;
  s = addNode(s, 250, 50).sketch;
  const [a, b] = s.shapes;
  const ab = connect(s, a.id, b.id, "end");
  assert.equal(ab.edge?.head, "end");
  assert.equal(connect(ab.sketch, a.id, b.id, "end").edge, null);
  const ba = connect(ab.sketch, b.id, a.id, "end");
  assert.ok(ba.edge);
  assert.equal(connect(ba.sketch, b.id, a.id, "end").edge, null);
  // The pair is pulled apart so both arrows show.
  const e1 = edgeEnds(ba.sketch, ab.edge!)!;
  const e2 = edgeEnds(ba.sketch, ba.edge!)!;
  assert.ok(Math.abs(e1.a.y - e2.b.y) > 5);
  // A plain line takes no second line either way.
  const plain = connect(s, a.id, b.id).sketch;
  assert.equal(connect(plain, b.id, a.id, "end").edge, null);
  // Heads can be changed on an existing line.
  const both = updateEdges(ab.sketch, [ab.edge!.id], { head: "both" });
  assert.equal(both.edges[0].head, "both");
  assert.match(exportSvg(both)!.svg, /marker-start="url\(#sketch-arrow-ink\)" marker-end="url\(#sketch-arrow-ink\)"/);
});

test("colours go on shapes and lines, and the arrowhead takes the line's colour", () => {
  const s = tree();
  const ids = [s.shapes[0].id, s.edges[0].id];
  const coloured = colorItems(s, ids, "blue");
  assert.equal(coloured.shapes[0].color, "blue");
  assert.equal(coloured.edges[0].color, "blue");
  assert.equal(coloured.shapes[1].color, undefined);
  const arrow = updateEdges(coloured, [s.edges[0].id], { head: "end" });
  const svg = exportSvg(arrow)!.svg;
  assert.match(svg, new RegExp(`stroke="${COLORS.blue.stroke}"[^>]*marker-end="url\\(#sketch-arrow-blue\\)"`));
  // Back to no colour drops the field, so the draft stays as it was before colours.
  assert.ok(!("color" in colorItems(coloured, ids, undefined).shapes[0]));
});

test("tables: cells, tints, resizing keeps values in place, and indices", () => {
  let { sketch: s, shape: t } = addTable(EMPTY_SKETCH, 100, 100, 2, 3);
  s = setTableCell(s, t.id, 4, "7");
  s = tintTableCell(s, t.id, 4, "green");
  let table = s.shapes[0];
  assert.ok(table.kind === "table");
  assert.equal(tableCellAt(table, 100 + CELL * 1.5, 100 + CELL * 1.5), 4);
  assert.equal(tableCellAt(table, 90, 100), -1);
  s = resizeTable(s, t.id, 3, 2);
  table = s.shapes[0];
  assert.ok(table.kind === "table");
  // (row 1, col 1) is still "7" though the row length changed from 3 to 2.
  assert.equal(table.cells[1 * 2 + 1], "7");
  assert.equal(table.tints[3], "green");
  assert.equal(table.cells.length, 6);
  const svg = exportSvg(s)!;
  assert.match(svg.svg, />7</);
  // The exported picture has room for the row and column numbers.
  assert.equal(svg.width, CELL * 2 + INDEX_GAP + 32);
});

test("text labels size their box from the text and are left out of the image when empty", () => {
  const { sketch, shape } = addText(EMPTY_SKETCH, 100, 100);
  assert.equal(exportSvg(sketch), null);
  const named = updateShape(sketch, shape.id, { label: "left" });
  assert.match(exportSvg(named)!.svg, />left</);
  assert.match(drawingMarkup(sketch, { placeholders: true }), />Text</);
});

test("layer order: bring to front and send to back keep the moved shapes' own order", () => {
  const s = { shapes: cells(0, 100, 200, 300).shapes, edges: [] };
  assert.deepEqual(reorderShapes(s, ["c0", "c2"], "front").shapes.map((x) => x.id), ["c1", "c3", "c0", "c2"]);
  assert.deepEqual(reorderShapes(s, ["c3", "c1"], "back").shapes.map((x) => x.id), ["c1", "c3", "c0", "c2"]);
  // The top-most shape is the one hit.
  const over = { shapes: [{ ...s.shapes[0] }, { ...s.shapes[0], id: "top" }], edges: [] };
  assert.equal(shapeAt(over, 10, 110)?.id, "top");
  assert.equal(shapeAt(reorderShapes(over, ["top"], "back"), 10, 110)?.id, "c0");
});

test("grid snapping rounds to the nearest grid step", () => {
  assert.equal(snapToGrid(GRID * 3 + 7), GRID * 3);
  assert.equal(snapToGrid(GRID * 3 + 9), GRID * 4);
});

test("sketches saved before this change still load: mark becomes orange, arrow becomes an end head", () => {
  const old = {
    shapes: [
      { id: "n1", kind: "node", x: 50, y: 50, r: 24, label: "1", mark: true },
      { id: "c1", kind: "cell", x: 100, y: 100, label: "", mark: false },
    ],
    edges: [{ id: "e1", from: "n1", to: "c1", arrow: true }, { id: "e2", from: "c1", to: "n1", arrow: false }],
  };
  const s = parseSketch(JSON.stringify(old));
  assert.deepEqual(s.shapes[0], { id: "n1", kind: "node", x: 50, y: 50, r: 24, label: "1", color: "orange" });
  assert.deepEqual(s.shapes[1], { id: "c1", kind: "cell", x: 100, y: 100, label: "" });
  assert.equal(s.edges[0].head, "end");
  assert.equal(s.edges[1].head, "none");
  assert.ok(exportSvg(s));
  // A new sketch reads back as it was written.
  const t = addTable(colorItems(tree(), [tree().shapes[0].id], "red"), 10, 300).sketch;
  assert.deepEqual(parseSketch(JSON.stringify(t)), t);
});

test("the palette is five highlight colours; a stored gray reads as no colour (D84)", () => {
  assert.deepEqual(COLOR_KEYS, ["orange", "blue", "green", "red", "purple"]);
  const old = { shapes: [{ id: "n1", kind: "node", x: 50, y: 50, r: 24, label: "", color: "gray" }], edges: [] };
  assert.equal(parseSketch(JSON.stringify(old)).shapes[0].color, undefined);
});

test("a selected group's frame wraps its shapes with a margin, and needs two shapes", () => {
  const s = tree();
  const [r, a, b] = s.shapes;
  const all = itemsInBox(s, { x: 0, y: 0, w: 400, h: 300 });
  const f = groupFrame(s, all)!;
  const xs = [a.x, b.x, r.x];
  assert.equal(f.x, Math.min(...xs) - NODE_R - GROUP_PAD);
  assert.equal(f.x + f.w, Math.max(...xs) + NODE_R + GROUP_PAD);
  // Lines alone or one shape draw no frame, so nothing grabs.
  assert.equal(groupFrame(s, [r.id]), null);
  assert.equal(groupFrame(s, s.edges.map((e) => e.id)), null);
  assert.equal(groupFrame(s, []), null);
});

test("pressing inside the frame (empty space, a line) grabs the group; outside does not", () => {
  const s = tree();
  const [r, a, b] = s.shapes;
  const ids = itemsInBox(s, { x: 0, y: 0, w: 400, h: 300 });
  const f = groupFrame(s, ids)!;
  // Empty space between the two children, below the root.
  assert.equal(shapeAt(s, (a.x + b.x) / 2, a.y), null);
  assert.ok(insideGroup(s, ids, (a.x + b.x) / 2, a.y));
  // The middle of a line, which no shape covers.
  const mx = (r.x + a.x) / 2, my = (r.y + a.y) / 2;
  assert.equal(shapeAt(s, mx, my), null);
  assert.ok(edgeAt(s, mx, my, 6));
  assert.ok(insideGroup(s, ids, mx, my));
  // The frame's own margin counts; just past it does not, unless a finger's slack reaches.
  assert.ok(insideGroup(s, ids, f.x + 1, f.y + 1));
  assert.ok(!insideGroup(s, ids, f.x - 2, f.y + f.h / 2));
  assert.ok(insideGroup(s, ids, f.x - 2, f.y + f.h / 2, 8));
  assert.ok(!insideGroup(s, ids, f.x + f.w + 20, f.y));
  // A single selected shape has no frame, so its own hit test stays in charge.
  assert.ok(!insideGroup(s, [r.id], r.x, r.y));
});

test("moving a grabbed group moves each shape once and its lines follow", () => {
  const s = tree();
  const ids = itemsInBox(s, { x: 0, y: 0, w: 400, h: 300 });
  const shapes = s.shapes.filter((x) => ids.includes(x.id)).map((x) => x.id);
  const moved = moveItems(s, shapes, 30, -10);
  s.shapes.forEach((x, i) => { assert.equal(moved.shapes[i].x, x.x + 30); assert.equal(moved.shapes[i].y, x.y - 10); });
  assert.deepEqual(moved.edges, s.edges);
  const before = edgeEnds(s, s.edges[0])!, after = edgeEnds(moved, moved.edges[0])!;
  assert.equal(after.a.x - before.a.x, 30);
});

// ---------- free lines (D90) ----------

const node = (s: Sketch, x: number, y: number) => addNode(s, x, y).sketch;

function free(): Sketch {
  const { sketch } = addLine(EMPTY_SKETCH, { x: 100, y: 100 }, { x: 200, y: 100 }, "end");
  return sketch;
}

test("a line can stand alone: two points, no shapes, drawn and exported", () => {
  const s = free();
  assert.equal(s.shapes.length, 0);
  const e = s.edges[0];
  assert.deepEqual([e.from, e.to, e.fromPoint, e.toPoint], [undefined, undefined, { x: 100, y: 100 }, { x: 200, y: 100 }]);
  assert.deepEqual(edgeEnds(s, e), { a: { x: 100, y: 100 }, b: { x: 200, y: 100 } });
  assert.match(drawingMarkup(s), /<line|<path/);
  assert.match(exportSvg(s)!.svg, /marker/);
  // The arrowhead's reach is inside the drawing's box.
  const b = bounds(s)!;
  assert.ok(b.x <= 94 && b.x + b.w >= 206);
});

test("a line of no length is not added", () => {
  assert.equal(addLine(EMPTY_SKETCH, { x: 5, y: 5 }, { x: 5, y: 5 }).edge, null);
});

test("a free end can point at a shape, and follows it when the shape moves", () => {
  const n = node(EMPTY_SKETCH, 300, 100);
  const id = n.shapes[0].id;
  const { sketch, edge } = addLine(n, { x: 100, y: 100 }, id, "end");
  assert.deepEqual(edgeEnds(sketch, edge!), { a: { x: 100, y: 100 }, b: { x: 300 - NODE_R, y: 100 } });
  const moved = moveItems(sketch, [id], 0, 50);
  assert.deepEqual(moved.edges[0].fromPoint, { x: 100, y: 100 });
  assert.ok(edgeEnds(moved, moved.edges[0])!.b.y > 100);
});

test("two shapes still join the old way, with from and to", () => {
  const s = node(node(EMPTY_SKETCH, 100, 100), 300, 100);
  const { edge } = addLine(s, s.shapes[0].id, s.shapes[1].id);
  assert.deepEqual([edge!.from, edge!.to, edge!.fromPoint], [s.shapes[0].id, s.shapes[1].id, undefined]);
});

test("an end turns to any direction, joins a shape, and never joins the shape at its other end", () => {
  let s = free();
  const id = s.edges[0].id;
  s = setLineEnd(s, id, "to", { x: 100, y: 250 });
  assert.deepEqual(s.edges[0].toPoint, { x: 100, y: 250 });
  s = node(s, 400, 400);
  const shape = s.shapes[0].id;
  s = setLineEnd(s, id, "to", shape);
  assert.deepEqual([s.edges[0].to, s.edges[0].toPoint], [shape, undefined]);
  assert.equal(setLineEnd(s, id, "from", shape), s);
  // Back to a point.
  s = setLineEnd(s, id, "to", { x: 10, y: 10 });
  assert.deepEqual([s.edges[0].to, s.edges[0].toPoint], [undefined, { x: 10, y: 10 }]);
});

test("a free line moves and scales with the selection; an attached line does not move on its own", () => {
  const s = free();
  const id = s.edges[0].id;
  assert.deepEqual(movableIds(s, [id]), [id]);
  const m = moveItems(s, [id], 10, -20);
  assert.deepEqual([m.edges[0].fromPoint, m.edges[0].toPoint], [{ x: 110, y: 80 }, { x: 210, y: 80 }]);
  const k = scaleItems(s, [id], { x: 100, y: 100 }, 2);
  assert.deepEqual(k.edges[0].toPoint, { x: 300, y: 100 });
  assert.deepEqual(selectionBox(s, [id]), { x: 100, y: 100, w: 100, h: 0 });
  const joined = node(node(EMPTY_SKETCH, 100, 100), 300, 100);
  const c = connect(joined, joined.shapes[0].id, joined.shapes[1].id);
  assert.deepEqual(movableIds(c.sketch, [c.edge!.id]), []);
});

test("an area drag takes a free line it crosses, and leaves one it misses", () => {
  const s = free();
  assert.deepEqual(itemsInBox(s, { x: 140, y: 80, w: 20, h: 40 }), [s.edges[0].id]);
  assert.deepEqual(itemsInBox(s, { x: 140, y: 120, w: 20, h: 40 }), []);
  assert.ok(segmentTouchesBox({ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 40, y: 40, w: 5, h: 5 }));
  assert.ok(!segmentTouchesBox({ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 60, y: 0, w: 5, h: 5 }));
});

test("copy and paste: a free line copies alone; a connector copied without its shapes becomes free", () => {
  const s = free();
  const part = copyItems(s, [s.edges[0].id]);
  const { sketch, ids } = pasteItems(s, part, 16, 16);
  assert.equal(sketch.edges.length, 2);
  assert.deepEqual(sketch.edges[1].fromPoint, { x: 116, y: 116 });
  assert.deepEqual(ids, [sketch.edges[1].id]);
  const joined = node(node(EMPTY_SKETCH, 100, 100), 300, 100);
  const c = connect(joined, joined.shapes[0].id, joined.shapes[1].id);
  const lone = copyItems(c.sketch, [c.edge!.id]);
  assert.deepEqual([lone.edges[0].from, lone.edges[0].fromPoint], [undefined, { x: 100 + NODE_R, y: 100 }]);
  // A whole tree still copies with its lines as they are.
  const tree = copyItems(c.sketch, joined.shapes.map((x) => x.id));
  assert.equal(tree.edges[0].from, joined.shapes[0].id);
});

test("deleting the shape a mixed line points at removes the line; deleting a free line removes it", () => {
  const n = node(EMPTY_SKETCH, 300, 100);
  const { sketch } = addLine(n, { x: 100, y: 100 }, n.shapes[0].id);
  assert.equal(removeItems(sketch, [n.shapes[0].id]).edges.length, 0);
  const s = free();
  assert.equal(removeItems(s, [s.edges[0].id]).edges.length, 0);
});

test("stored free lines read back; broken ends and old two-shape lines are handled", () => {
  const s = node(free(), 300, 300);
  const mixed = addLine(s, { x: 0, y: 0 }, s.shapes[0].id).sketch;
  assert.deepEqual(parseSketch(JSON.stringify(mixed)), mixed);
  const broken = { shapes: [], edges: [{ id: "e1", fromPoint: { x: 1, y: "a" }, toPoint: { x: 5, y: 5 }, head: "none" }] };
  assert.equal(parseSketch(JSON.stringify(broken))!.edges.length, 0);
  const old = { shapes: [{ id: "n1", kind: "node", x: 1, y: 1, r: 24, label: "" }, { id: "n2", kind: "node", x: 200, y: 1, r: 24, label: "" }],
    edges: [{ id: "e1", from: "n1", to: "n2", head: "end" }] };
  const read = parseSketch(JSON.stringify(old))!;
  assert.deepEqual([read.edges[0].from, read.edges[0].to], ["n1", "n2"]);
});

test("a free line in a group: the frame wraps it, and a lone free line draws no frame", () => {
  const s = node(free(), 300, 300);
  const ids = [s.shapes[0].id, s.edges[0].id];
  const f = groupFrame(s, ids)!;
  assert.equal(f.x, 100 - GROUP_PAD);
  assert.ok(insideGroup(s, ids, 150, 100));
  assert.equal(groupFrame(s, [s.edges[0].id]), null);
});
