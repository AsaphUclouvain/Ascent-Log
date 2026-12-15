/**
 * Edits on a sketch. Each returns a new sketch and leaves the one it was given alone, so the
 * editor can keep earlier states for Undo.
 */
import {
  CELL, CELL_MAX, CELL_MIN, GRID, LABEL_MAX, NODE_R, TABLE_MAX, TEXT_MAX, TEXT_MIN, TEXT_SIZE,
  boxOf, cellSize, clamp, clampRadius, edgeEnds, endOf, hasFreeEnd, newId, pointBox, unionBox,
  type ArrowHead, type Box, type ColorKey, type LineEnd, type LineSide, type Point, type Sketch, type SketchCell, type SketchEdge, type SketchNode,
  type SketchShape, type SketchTable, type SketchText,
} from "./model";

// ---------- one shape ----------

export type ShapePatch = Partial<{
  x: number; y: number; r: number; size: number; label: string; color: ColorKey | undefined; indices: boolean;
}>;

/** Keeps a shape's numbers in range after an edit: a node grows to fit a longer label. */
function normalise(shape: SketchShape): SketchShape {
  switch (shape.kind) {
    case "node": return { ...shape, label: shape.label.slice(0, LABEL_MAX), r: clampRadius(shape.r, shape.label.slice(0, LABEL_MAX)) };
    case "cell": return { ...shape, label: shape.label.slice(0, LABEL_MAX), size: shape.size === undefined ? undefined : Math.round(clamp(shape.size, CELL_MIN, CELL_MAX)) };
    case "table": return { ...shape, size: Math.round(clamp(shape.size, CELL_MIN, CELL_MAX)) };
    case "text": return { ...shape, label: shape.label.slice(0, LABEL_MAX * 2), size: Math.round(clamp(shape.size, TEXT_MIN, TEXT_MAX)) };
  }
}

function withoutUndefined<T extends object>(o: T): T {
  const out = { ...o };
  for (const k of Object.keys(out) as (keyof T)[]) if (out[k] === undefined) delete out[k];
  return out;
}

export function updateShape(sketch: Sketch, id: string, patch: ShapePatch): Sketch {
  return updateShapes(sketch, [id], patch);
}

/** Applies one patch to many shapes; a field a shape doesn't have is left out for it. */
export function updateShapes(sketch: Sketch, ids: string[], patch: ShapePatch): Sketch {
  const set = new Set(ids);
  return {
    ...sketch,
    shapes: sketch.shapes.map((s) => {
      if (!set.has(s.id)) return s;
      const own: ShapePatch = { ...patch };
      if (s.kind !== "node") delete own.r;
      if (s.kind === "node") delete own.size;
      if (s.kind === "table") delete own.label;
      if (s.kind !== "table") delete own.indices;
      return withoutUndefined(normalise({ ...s, ...own } as SketchShape));
    }),
  };
}

export type EdgePatch = Partial<{ head: ArrowHead; color: ColorKey | undefined; label: string; dashed: boolean }>;

export function updateEdges(sketch: Sketch, ids: string[], patch: EdgePatch): Sketch {
  const set = new Set(ids);
  return {
    ...sketch,
    edges: sketch.edges.map((e) => (set.has(e.id) ? withoutUndefined({ ...e, ...patch }) : e)),
  };
}

/** Gives shapes and lines one colour (undefined: back to black on white). Table cells keep their own tints. */
export function colorItems(sketch: Sketch, ids: string[], color: ColorKey | undefined): Sketch {
  return updateEdges(updateShapes(sketch, ids, { color }), ids, { color });
}

// ---------- adding ----------

/** The sketch with `shape` added on top, and the shape, for the caller to select. */
function withShape<S extends SketchShape>(sketch: Sketch, shape: S): { sketch: Sketch; shape: S } {
  return { sketch: { ...sketch, shapes: [...sketch.shapes, shape] }, shape };
}

export function addNode(sketch: Sketch, x: number, y: number): { sketch: Sketch; shape: SketchNode } {
  const shape: SketchNode = { id: newId("n"), kind: "node", x: Math.round(x), y: Math.round(y), r: NODE_R, label: "" };
  return withShape(sketch, shape);
}

/** A cell centred on the tap, flush against a nearby cell so cells line up into an array. */
export function addCell(sketch: Sketch, x: number, y: number): { sketch: Sketch; shape: SketchCell } {
  const at = snapCell(sketch, x - CELL / 2, y - CELL / 2, CELL);
  const shape: SketchCell = { id: newId("c"), kind: "cell", x: at.x, y: at.y, label: "" };
  return withShape(sketch, shape);
}

export const TABLE_ROWS = 3;
export const TABLE_COLS = 4;

/** A table with its top-left corner near the tap, so it opens down and to the right. */
export function addTable(sketch: Sketch, x: number, y: number, rows = TABLE_ROWS, cols = TABLE_COLS): { sketch: Sketch; shape: SketchTable } {
  const shape: SketchTable = {
    id: newId("t"), kind: "table", x: Math.round(x), y: Math.round(y), rows, cols, size: CELL,
    cells: Array(rows * cols).fill(""), tints: Array(rows * cols).fill(""), indices: true,
  };
  return withShape(sketch, shape);
}

export function addText(sketch: Sketch, x: number, y: number): { sketch: Sketch; shape: SketchText } {
  const shape: SketchText = { id: newId("x"), kind: "text", x: Math.round(x), y: Math.round(y), label: "", size: TEXT_SIZE };
  return withShape(sketch, shape);
}

const oneWay = (head: ArrowHead) => head === "end" || head === "start";

/**
 * Adds a line, unless the two ends are the same shape or already joined. The one exception is
 * a directed graph's pair: a one-way arrow may get a one-way arrow back (A to B and B to A).
 */
export function connect(sketch: Sketch, from: string, to: string, head: ArrowHead = "none"): { sketch: Sketch; edge: SketchEdge | null } {
  if (from === to) return { sketch, edge: null };
  const joined = sketch.edges.filter((e) => (e.from === from && e.to === to) || (e.from === to && e.to === from));
  const reversePair = joined.length === 1 && joined[0].from === to && oneWay(joined[0].head) && oneWay(head);
  if (joined.length > 0 && !reversePair) return { sketch, edge: null };
  const edge: SketchEdge = { id: newId("e"), from, to, head };
  return { sketch: { ...sketch, edges: [...sketch.edges, edge] }, edge };
}

/** The edge fields for one end: a shape id goes in `from`/`to`, a point in `fromPoint`/`toPoint`. */
function endFields(side: LineSide, end: LineEnd): Partial<SketchEdge> {
  if (typeof end === "string") return side === "from" ? { from: end } : { to: end };
  const p = { x: Math.round(end.x), y: Math.round(end.y) };
  return side === "from" ? { fromPoint: p } : { toPoint: p };
}

/** The edge with one end replaced, the old end's field on that side dropped. */
function withEnd(edge: SketchEdge, side: LineSide, end: LineEnd): SketchEdge {
  const next = { ...edge };
  delete next[side];
  delete next[`${side}Point`];
  return { ...next, ...endFields(side, end) };
}

/**
 * Adds a line between any two ends: two shapes join as with `connect` (its rules apply), and an
 * end on empty canvas is a free point, so a line can stand alone or point at a shape.
 */
export function addLine(sketch: Sketch, from: LineEnd, to: LineEnd, head: ArrowHead = "none"): { sketch: Sketch; edge: SketchEdge | null } {
  if (typeof from === "string" && typeof to === "string") return connect(sketch, from, to, head);
  const edge = { id: newId("e"), ...endFields("from", from), ...endFields("to", to), head } as SketchEdge;
  if (!edgeEnds(sketch, edge)) return { sketch, edge: null };
  return { sketch: { ...sketch, edges: [...sketch.edges, edge] }, edge };
}

/**
 * Moves one end of a line to a point or onto a shape. Left as it was when the result would not
 * show (both ends on one shape, or no length).
 */
export function setLineEnd(sketch: Sketch, id: string, side: LineSide, end: LineEnd): Sketch {
  const edge = sketch.edges.find((e) => e.id === id);
  if (!edge) return sketch;
  const other = endOf(edge, side === "from" ? "to" : "from");
  if (typeof end === "string" && end === other) return sketch;
  const next = withEnd(edge, side, end);
  if (!edgeEnds(sketch, next)) return sketch;
  return { ...sketch, edges: sketch.edges.map((e) => (e.id === id ? next : e)) };
}

// ---------- array cells ----------

function cellAt(sketch: Sketch, x: number, y: number, except?: Set<string>): SketchCell | undefined {
  return sketch.shapes.find(
    (s): s is SketchCell => s.kind === "cell" && !except?.has(s.id) && Math.abs(s.x - x) < 1 && Math.abs(s.y - y) < 1,
  );
}

/**
 * Where a cell of side `side` dropped with its top-left at (x, y) lands: flush against the
 * nearest side of another cell of the same size when it is close, so cells line up into an
 * array, else where it was dropped.
 */
export function snapCell(sketch: Sketch, x: number, y: number, side = CELL, except?: string | Set<string>): { x: number; y: number } {
  const skip = typeof except === "string" ? new Set([except]) : except;
  const reach = side * 0.6;
  let best: { x: number; y: number; d: number } | null = null;
  for (const s of sketch.shapes) {
    if (s.kind !== "cell" || skip?.has(s.id) || cellSize(s) !== side) continue;
    for (const [dx, dy] of [[side, 0], [-side, 0], [0, side], [0, -side]]) {
      const sx = s.x + dx;
      const sy = s.y + dy;
      const d = Math.hypot(sx - x, sy - y);
      if (d <= reach && (!best || d < best.d) && !cellAt(sketch, sx, sy, skip)) best = { x: sx, y: sy, d };
    }
  }
  return best ? { x: best.x, y: best.y } : { x: Math.round(x), y: Math.round(y) };
}

/** Adds a cell of the same size right after the given one, at the end of its row. */
export function appendCell(sketch: Sketch, afterId: string): { sketch: Sketch; shape: SketchCell | null } {
  const from = sketch.shapes.find((s): s is SketchCell => s.kind === "cell" && s.id === afterId);
  if (!from) return { sketch, shape: null };
  const side = cellSize(from);
  let x = from.x + side;
  while (cellAt(sketch, x, from.y)) x += side;
  const shape: SketchCell = { id: newId("c"), kind: "cell", x, y: from.y, label: "", ...(from.size === undefined ? {} : { size: from.size }) };
  return withShape(sketch, shape);
}

// ---------- tables ----------

function patchTable(sketch: Sketch, id: string, change: (t: SketchTable) => SketchTable): Sketch {
  return { ...sketch, shapes: sketch.shapes.map((s) => (s.id === id && s.kind === "table" ? change(s) : s)) };
}

/** Changes a table's rows and columns; each value keeps its row and column. */
export function resizeTable(sketch: Sketch, id: string, rows: number, cols: number): Sketch {
  rows = clamp(Math.round(rows), 1, TABLE_MAX);
  cols = clamp(Math.round(cols), 1, TABLE_MAX);
  return patchTable(sketch, id, (t) => {
    const cells: string[] = [];
    const tints: SketchTable["tints"] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const old = r < t.rows && c < t.cols ? r * t.cols + c : -1;
        cells.push(old >= 0 ? t.cells[old] : "");
        tints.push(old >= 0 ? t.tints[old] : "");
      }
    }
    return { ...t, rows, cols, cells, tints };
  });
}

export function setTableCell(sketch: Sketch, id: string, index: number, label: string): Sketch {
  return patchTable(sketch, id, (t) => (index < 0 || index >= t.cells.length ? t
    : { ...t, cells: t.cells.map((v, i) => (i === index ? label.slice(0, LABEL_MAX) : v)) }));
}

export function tintTableCell(sketch: Sketch, id: string, index: number, color: ColorKey | undefined): Sketch {
  return patchTable(sketch, id, (t) => (index < 0 || index >= t.tints.length ? t
    : { ...t, tints: t.tints.map((v, i) => (i === index ? color ?? "" : v)) }));
}

// ---------- many items ----------

/** Removes shapes with their lines, and lines. */
export function removeItems(sketch: Sketch, ids: string[]): Sketch {
  const set = new Set(ids);
  return {
    shapes: sketch.shapes.filter((s) => !set.has(s.id)),
    edges: sketch.edges.filter((e) => !set.has(e.id) && !(e.from && set.has(e.from)) && !(e.to && set.has(e.to))),
  };
}

/** The selected items a move or a scale changes: shapes, and lines with a free end. */
export function movableIds(sketch: Sketch, ids: string[]): string[] {
  const set = new Set(ids);
  return [
    ...sketch.shapes.filter((s) => set.has(s.id)).map((s) => s.id),
    ...sketch.edges.filter((e) => set.has(e.id) && hasFreeEnd(e)).map((e) => e.id),
  ];
}

/** The box around what moving `ids` moves: the selected shapes and the free ends of selected lines. */
export function selectionBox(sketch: Sketch, ids: string[]): Box | null {
  const set = new Set(ids);
  const boxes = sketch.shapes.filter((s) => set.has(s.id)).map(boxOf);
  for (const e of sketch.edges) {
    if (!set.has(e.id)) continue;
    if (e.fromPoint) boxes.push(pointBox(e.fromPoint));
    if (e.toPoint) boxes.push(pointBox(e.toPoint));
  }
  return unionBox(boxes);
}

/** How far the frame around a selected group sits outside the shapes. */
export const GROUP_PAD = 8;

/**
 * The frame drawn around a selection of two or more things that move (shapes, free lines), or
 * null for less. Pressing anywhere inside it (empty space, a line, any shape) grabs the whole
 * group; the dialog draws and hit-tests this same box.
 */
export function groupFrame(sketch: Sketch, ids: string[]): Box | null {
  const items = movableIds(sketch, ids);
  if (items.length < 2) return null;
  const b = selectionBox(sketch, items);
  return b && { x: b.x - GROUP_PAD, y: b.y - GROUP_PAD, w: b.w + GROUP_PAD * 2, h: b.h + GROUP_PAD * 2 };
}

/** Whether (x, y) is inside the group's frame; `slack` widens it for a finger. */
export function insideGroup(sketch: Sketch, ids: string[], x: number, y: number, slack = 0): boolean {
  const f = groupFrame(sketch, ids);
  return !!f && x >= f.x - slack && x <= f.x + f.w + slack && y >= f.y - slack && y <= f.y + f.h + slack;
}

/** A point changed by `f`, rounded to whole pixels. */
const mapPoint = (p: Point, f: (v: number, axis: "x" | "y") => number): Point => ({ x: Math.round(f(p.x, "x")), y: Math.round(f(p.y, "y")) });

/** A line with its free ends changed by `f`; ends on shapes follow their shapes on their own. */
const mapEnds = (e: SketchEdge, f: (v: number, axis: "x" | "y") => number): SketchEdge => ({
  ...e,
  ...(e.fromPoint ? { fromPoint: mapPoint(e.fromPoint, f) } : {}),
  ...(e.toPoint ? { toPoint: mapPoint(e.toPoint, f) } : {}),
});

/** The selected lines' free ends changed by `f`. */
const mapFreeEnds = (sketch: Sketch, set: Set<string>, f: (v: number, axis: "x" | "y") => number): SketchEdge[] =>
  sketch.edges.map((e) => (set.has(e.id) && hasFreeEnd(e) ? mapEnds(e, f) : e));

/** Moves shapes and the free ends of selected lines by (dx, dy). Ends on shapes follow the shapes. */
export function moveItems(sketch: Sketch, ids: string[], dx: number, dy: number): Sketch {
  const set = new Set(ids);
  if (dx === 0 && dy === 0) return sketch;
  return {
    shapes: sketch.shapes.map((s) => (set.has(s.id) ? { ...s, x: s.x + dx, y: s.y + dy } : s)),
    edges: mapFreeEnds(sketch, set, (v, axis) => v + (axis === "x" ? dx : dy)),
  };
}

/** How far a group may scale, so no shape leaves its own size range. */
export const SCALE_MIN = 0.25;
export const SCALE_MAX = 4;

/**
 * Scales shapes by `k` around `origin`: positions and sizes both, so a tree keeps its shape and
 * an array stays joined. Sizes stop at their limits (a node never gets too small for its label).
 * The free ends of selected lines scale with them.
 */
export function scaleItems(sketch: Sketch, ids: string[], origin: { x: number; y: number }, k: number): Sketch {
  const set = new Set(ids);
  k = clamp(k, SCALE_MIN, SCALE_MAX);
  const at = (v: number, o: number) => Math.round(o + (v - o) * k);
  return {
    edges: mapFreeEnds(sketch, set, (v, axis) => origin[axis] + (v - origin[axis]) * k),
    shapes: sketch.shapes.map((s) => {
      if (!set.has(s.id)) return s;
      switch (s.kind) {
        case "node": return { ...s, x: at(s.x, origin.x), y: at(s.y, origin.y), r: clampRadius(s.r * k, s.label) };
        case "cell": return { ...s, x: at(s.x, origin.x), y: at(s.y, origin.y), size: Math.round(clamp(cellSize(s) * k, CELL_MIN, CELL_MAX)) };
        case "table": return { ...s, x: at(s.x, origin.x), y: at(s.y, origin.y), size: Math.round(clamp(s.size * k, CELL_MIN, CELL_MAX)) };
        case "text": return { ...s, x: at(s.x, origin.x), y: at(s.y, origin.y), size: Math.round(clamp(s.size * k, TEXT_MIN, TEXT_MAX)) };
      }
    }),
  };
}

export function snapToGrid(v: number, step = GRID): number {
  return Math.round(v / step) * step;
}

/** Puts layered shapes on top ("front") or under every other shape ("back"), keeping their own order. */
export function reorderShapes(sketch: Sketch, ids: string[], to: "front" | "back"): Sketch {
  const set = new Set(ids);
  const moved = sketch.shapes.filter((s) => set.has(s.id));
  const rest = sketch.shapes.filter((s) => !set.has(s.id));
  return { ...sketch, shapes: to === "front" ? [...rest, ...moved] : [...moved, ...rest] };
}

/**
 * The part of a sketch to copy: the chosen shapes, the lines between them (chosen or not, so a
 * copied tree keeps its lines), and every chosen line. A chosen line's end on a shape that is
 * not copied becomes a free end where it was drawn, so a line copied alone stays a line.
 */
export function copyItems(sketch: Sketch, ids: string[]): Sketch {
  const set = new Set(ids);
  const shapes = sketch.shapes.filter((s) => set.has(s.id));
  const kept = new Set(shapes.map((s) => s.id));
  const keptEnd = (id: string | undefined) => id === undefined || kept.has(id);
  const edges: SketchEdge[] = [];
  for (const e of sketch.edges) {
    if (keptEnd(e.from) && keptEnd(e.to) && (set.has(e.id) || !hasFreeEnd(e))) { edges.push(e); continue; }
    if (!set.has(e.id)) continue;
    const ends = edgeEnds(sketch, e);
    if (!ends) continue;
    let out = e;
    if (!keptEnd(e.from)) out = withEnd(out, "from", ends.a);
    if (!keptEnd(e.to)) out = withEnd(out, "to", ends.b);
    edges.push(out);
  }
  return { shapes, edges };
}

/** Adds a copied part, moved by (dx, dy), with new ids; returns the new items' ids to select. */
export function pasteItems(sketch: Sketch, part: Sketch, dx: number, dy: number): { sketch: Sketch; ids: string[] } {
  const ids = new Map<string, string>();
  const shapes = part.shapes.map((s) => {
    const id = newId(s.id[0] ?? "s");
    ids.set(s.id, id);
    return { ...s, id, x: s.x + dx, y: s.y + dy };
  });
  const endIn = (id: string | undefined) => id === undefined || ids.has(id);
  const edges = part.edges
    .filter((e) => endIn(e.from) && endIn(e.to))
    .map((e) => ({
      ...mapEnds(e, (v, axis) => v + (axis === "x" ? dx : dy)), id: newId("e"),
      ...(e.from !== undefined ? { from: ids.get(e.from)! } : {}),
      ...(e.to !== undefined ? { to: ids.get(e.to)! } : {}),
    }));
  return {
    sketch: { shapes: [...sketch.shapes, ...shapes], edges: [...sketch.edges, ...edges] },
    ids: [...shapes.map((s) => s.id), ...edges.map((e) => e.id)],
  };
}
