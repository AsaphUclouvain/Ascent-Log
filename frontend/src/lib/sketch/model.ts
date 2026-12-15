/**
 * The quick sketch's data: circles (nodes), squares (array cells), tables (grids, DP tables,
 * matrices), free text (pointer names, notes) and lines between shapes, kept as plain data.
 * Everything in lib/sketch is pure, so the editor, the image export and the tests share it.
 *
 * Units are CSS pixels. A node's and a text's (x, y) is its centre; a cell's and a table's
 * (x, y) is its top-left corner. The order of `shapes` is the layer order: later is on top.
 * Lines are always drawn under the shapes, so they never cut through a node.
 */

/**
 * The palette: five highlight colours, few enough to mean something (current, visited,
 * found...) and not a paint box. A shape takes a key, not a colour, so the picture stays in
 * one style.
 */
export type ColorKey = "orange" | "blue" | "green" | "red" | "purple";

export const COLORS: Record<ColorKey, { stroke: string; fill: string; name: string }> = {
  orange: { stroke: "#E8590C", fill: "#FDEBDD", name: "Orange" },
  blue: { stroke: "#1C7ED6", fill: "#E3EFFB", name: "Blue" },
  green: { stroke: "#2F9E44", fill: "#E3F4E7", name: "Green" },
  red: { stroke: "#E03131", fill: "#FCE5E5", name: "Red" },
  purple: { stroke: "#7048E8", fill: "#ECE7FD", name: "Purple" },
};
export const COLOR_KEYS = Object.keys(COLORS) as ColorKey[];

interface ShapeBase {
  id: string;
  x: number;
  y: number;
  /** Missing: black outline on white. */
  color?: ColorKey;
}

export interface SketchNode extends ShapeBase {
  kind: "node";
  r: number;
  label: string;
}

export interface SketchCell extends ShapeBase {
  kind: "cell";
  label: string;
  /** Side in px; missing means CELL (sketches saved before cells could be scaled). */
  size?: number;
}

export interface SketchTable extends ShapeBase {
  kind: "table";
  rows: number;
  cols: number;
  /** Side of one cell in px. */
  size: number;
  /** Row-major, rows * cols long. */
  cells: string[];
  /** A tint per cell ("" for none), rows * cols long: the current cell of a DP table, a path. */
  tints: (ColorKey | "")[];
  /** Row and column numbers from 0 drawn outside the grid. */
  indices: boolean;
}

export interface SketchText extends ShapeBase {
  kind: "text";
  label: string;
  /** Font size in px. */
  size: number;
}

export type SketchShape = SketchNode | SketchCell | SketchTable | SketchText;
export type ShapeKind = SketchShape["kind"];

/** Which ends of a line carry an arrowhead. "end" points at `to`. */
export type ArrowHead = "none" | "end" | "start" | "both";
export const ARROW_HEADS: ArrowHead[] = ["none", "end", "start", "both"];

export interface SketchEdge {
  id: string;
  from: string;
  to: string;
  head: ArrowHead;
  color?: ColorKey;
  /** A weight or a name ("next", "5"), drawn beside the middle of the line. */
  label?: string;
  dashed?: boolean;
}

export interface Sketch {
  shapes: SketchShape[];
  edges: SketchEdge[];
}

export const EMPTY_SKETCH: Sketch = { shapes: [], edges: [] };

export const CELL = 44;
export const CELL_MIN = 24;
export const CELL_MAX = 120;
export const NODE_R = 24;
export const NODE_R_MIN = 14;
export const NODE_R_MAX = 90;
export const TEXT_SIZE = 16;
export const TEXT_MIN = 10;
export const TEXT_MAX = 48;
export const TABLE_MAX = 20;
export const LABEL_MAX = 24;
export const EDGE_LABEL_MAX = 12;
/** The grid shapes snap to when grid snapping is on; the canvas dots use the same step. */
export const GRID = 16;

export const FONT_SIZE = 14;
export const EDGE_FONT_SIZE = 12;
export const INDEX_FONT_SIZE = 11;
/** Room outside a table for its row and column numbers. */
export const INDEX_GAP = 18;
/** Rough width of one character as a share of the font size, so sizes need no DOM. */
const CHAR_W = 0.6;

export const INK = "#1F2328";
export const MUTED = "#6B7280";
export const PAPER = "#FFFFFF";

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

let counter = 0;
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}`;
}

export function strokeOf(color: ColorKey | undefined | ""): string {
  return color ? COLORS[color].stroke : INK;
}

export function fillOf(color: ColorKey | undefined | ""): string {
  return color ? COLORS[color].fill : PAPER;
}

// ---------- sizes ----------

export function textWidth(label: string, size = FONT_SIZE): number {
  return label.length * size * CHAR_W;
}

/** The smallest radius that still fits the node's label. */
export function minRadius(label: string): number {
  return Math.min(NODE_R_MAX, Math.max(NODE_R_MIN, Math.ceil(textWidth(label) / 2 + 7)));
}

export function clampRadius(r: number, label: string): number {
  return Math.round(clamp(r, minRadius(label), NODE_R_MAX));
}

export function cellSize(cell: SketchCell): number {
  return cell.size ?? CELL;
}

/** A square keeps its size, so a long label gets a smaller font instead. */
export function boxFontSize(label: string, side = CELL): number {
  const full = Math.min(FONT_SIZE, Math.max(10, side * 0.32));
  if (!label) return full;
  return Math.max(8, Math.min(full, (side - 8) / (label.length * CHAR_W)));
}

// ---------- geometry ----------

export interface Box { x: number; y: number; w: number; h: number }
export interface Point { x: number; y: number }

/** The shape's own outline as a box (a table's numbers are outside it). */
export function boxOf(shape: SketchShape): Box {
  switch (shape.kind) {
    case "node": return { x: shape.x - shape.r, y: shape.y - shape.r, w: shape.r * 2, h: shape.r * 2 };
    case "cell": { const s = cellSize(shape); return { x: shape.x, y: shape.y, w: s, h: s }; }
    case "table": return { x: shape.x, y: shape.y, w: shape.cols * shape.size, h: shape.rows * shape.size };
    case "text": {
      const w = Math.max(textWidth(shape.label || "Text", shape.size), shape.size) + 8;
      const h = shape.size * 1.4;
      return { x: shape.x - w / 2, y: shape.y - h / 2, w, h };
    }
  }
}

/** The box the shape takes in the picture, a table's numbers included. */
export function drawnBoxOf(shape: SketchShape): Box {
  const b = boxOf(shape);
  if (shape.kind === "table" && shape.indices) return { x: b.x - INDEX_GAP, y: b.y - INDEX_GAP, w: b.w + INDEX_GAP, h: b.h + INDEX_GAP };
  return b;
}

export function centerOf(shape: SketchShape): Point {
  const b = boxOf(shape);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

export function unionBox(boxes: Box[]): Box | null {
  if (boxes.length === 0) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const b of boxes) {
    minX = Math.min(minX, b.x); minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function boxesOverlap(a: Box, b: Box): boolean {
  return a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
}

/** Where the line from a shape's centre towards (tx, ty) leaves its outline. */
function boundaryPoint(shape: SketchShape, from: Point, tx: number, ty: number): Point {
  const dx = tx - from.x;
  const dy = ty - from.y;
  if (dx === 0 && dy === 0) return from;
  if (shape.kind === "node") {
    const len = Math.hypot(dx, dy);
    return { x: from.x + (dx / len) * shape.r, y: from.y + (dy / len) * shape.r };
  }
  const b = boxOf(shape);
  const t = Math.min(dx === 0 ? Infinity : b.w / 2 / Math.abs(dx), dy === 0 ? Infinity : b.h / 2 / Math.abs(dy));
  return { x: from.x + dx * t, y: from.y + dy * t };
}

/** Lines both ways between two shapes sit side by side, this far from the centre line. */
const PAIR_OFFSET = 5;

/**
 * A line's two ends, on the shapes' outlines; null when a shape is gone or they overlap.
 * When a line runs the other way between the same shapes (A to B and B to A in a directed
 * graph), each is moved a little to its own side so both arrows show.
 */
export function edgeEnds(sketch: Sketch, edge: SketchEdge): { a: Point; b: Point } | null {
  const from = sketch.shapes.find((s) => s.id === edge.from);
  const to = sketch.shapes.find((s) => s.id === edge.to);
  if (!from || !to) return null;
  let cf = centerOf(from);
  let ct = centerOf(to);
  const len = Math.hypot(ct.x - cf.x, ct.y - cf.y);
  if (len > 0 && sketch.edges.some((e) => e.from === edge.to && e.to === edge.from)) {
    // To the right of the direction of travel, so the two lines never swap sides.
    const ox = (-(ct.y - cf.y) / len) * PAIR_OFFSET;
    const oy = ((ct.x - cf.x) / len) * PAIR_OFFSET;
    cf = { x: cf.x + ox, y: cf.y + oy };
    ct = { x: ct.x + ox, y: ct.y + oy };
  }
  const a = boundaryPoint(from, cf, ct.x, ct.y);
  const b = boundaryPoint(to, ct, cf.x, cf.y);
  // Overlapping shapes: the ends would cross over, so draw nothing.
  if ((b.x - a.x) * (ct.x - cf.x) + (b.y - a.y) * (ct.y - cf.y) <= 0) return null;
  return { a, b };
}

/** Where a line's label sits: beside its middle, on the side away from the arrow pair. */
export function edgeLabelAt(ends: { a: Point; b: Point }): Point {
  const mx = (ends.a.x + ends.b.x) / 2;
  const my = (ends.a.y + ends.b.y) / 2;
  const len = Math.hypot(ends.b.x - ends.a.x, ends.b.y - ends.a.y) || 1;
  // Above a flat line, to the right of a steep one.
  let nx = -(ends.b.y - ends.a.y) / len;
  let ny = (ends.b.x - ends.a.x) / len;
  if (ny > 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
  return { x: mx + nx * 11, y: my + ny * 11 };
}

export function edgeLabelBox(sketch: Sketch, edge: SketchEdge): Box | null {
  if (!edge.label) return null;
  const ends = edgeEnds(sketch, edge);
  if (!ends) return null;
  const c = edgeLabelAt(ends);
  const w = textWidth(edge.label, EDGE_FONT_SIZE) + 6;
  const h = EDGE_FONT_SIZE * 1.4;
  return { x: c.x - w / 2, y: c.y - h / 2, w, h };
}

/** The drawing's extent, labels and table numbers included; null when it is empty. */
export function bounds(sketch: Sketch): Box | null {
  const boxes = sketch.shapes.filter((s) => s.kind !== "text" || s.label).map(drawnBoxOf);
  for (const e of sketch.edges) {
    const b = edgeLabelBox(sketch, e);
    if (b) boxes.push(b);
  }
  return unionBox(boxes);
}

// ---------- hit testing ----------

function hits(shape: SketchShape, x: number, y: number, slack: number): boolean {
  if (shape.kind === "node") return Math.hypot(x - shape.x, y - shape.y) <= shape.r + slack;
  const b = boxOf(shape);
  return x >= b.x - slack && x <= b.x + b.w + slack && y >= b.y - slack && y <= b.y + b.h + slack;
}

/** The top-most shape under a point. `slack` widens the target for fingers. */
export function shapeAt(sketch: Sketch, x: number, y: number, slack = 0): SketchShape | null {
  for (let i = sketch.shapes.length - 1; i >= 0; i--) {
    if (hits(sketch.shapes[i], x, y, slack)) return sketch.shapes[i];
  }
  return null;
}

/** The index of the table cell under a point, or -1. */
export function tableCellAt(table: SketchTable, x: number, y: number): number {
  const col = Math.floor((x - table.x) / table.size);
  const row = Math.floor((y - table.y) / table.size);
  if (col < 0 || row < 0 || col >= table.cols || row >= table.rows) return -1;
  return row * table.cols + col;
}

function distanceToSegment(px: number, py: number, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp(((px - a.x) * dx + (py - a.y) * dy) / len2, 0, 1);
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

export function edgeAt(sketch: Sketch, x: number, y: number, slack = 6): SketchEdge | null {
  for (let i = sketch.edges.length - 1; i >= 0; i--) {
    const ends = edgeEnds(sketch, sketch.edges[i]);
    if (ends && distanceToSegment(x, y, ends.a, ends.b) <= slack) return sketch.edges[i];
  }
  return null;
}

/**
 * What an area drag selects: every shape it touches, and every line whose two ends are both
 * selected, so a dragged-over tree comes with its lines.
 */
export function itemsInBox(sketch: Sketch, area: Box): string[] {
  const shapes = sketch.shapes.filter((s) => boxesOverlap(area, boxOf(s))).map((s) => s.id);
  const picked = new Set(shapes);
  const edges = sketch.edges.filter((e) => picked.has(e.from) && picked.has(e.to)).map((e) => e.id);
  return [...shapes, ...edges];
}
