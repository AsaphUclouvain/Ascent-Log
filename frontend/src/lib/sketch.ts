/**
 * The quick sketch: circles (nodes), squares (array cells) and lines between them, kept as
 * plain data. Everything here is pure, so the editor, the image export and the tests share it.
 *
 * Units are CSS pixels. A node's (x, y) is its centre; a cell's (x, y) is its top-left corner.
 */

export interface SketchNode {
  id: string;
  kind: "node";
  x: number;
  y: number;
  r: number;
  label: string;
  mark: boolean;
}

export interface SketchCell {
  id: string;
  kind: "cell";
  x: number;
  y: number;
  label: string;
  mark: boolean;
}

export type SketchShape = SketchNode | SketchCell;

export interface SketchEdge {
  id: string;
  from: string;
  to: string;
  arrow: boolean;
}

export interface Sketch {
  shapes: SketchShape[];
  edges: SketchEdge[];
}

export const EMPTY_SKETCH: Sketch = { shapes: [], edges: [] };

export const CELL = 44;
export const NODE_R = 24;
export const NODE_R_MIN = 14;
export const NODE_R_MAX = 90;
const FONT_SIZE = 14;
/** Rough width of one character as a share of the font size, so sizes need no DOM. */
const CHAR_W = 0.6;
const EXPORT_PAD = 16;

export const INK = "#1F2328";
export const MARK_FILL = "#FDEBDD";
export const MARK_STROKE = "#E8590C";

const FONT = "Inter, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

let counter = 0;
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}`;
}

// ---------- sizes ----------

function textWidth(label: string, size = FONT_SIZE): number {
  return label.length * size * CHAR_W;
}

/** The smallest radius that still fits the node's label. */
export function minRadius(label: string): number {
  return Math.min(NODE_R_MAX, Math.max(NODE_R_MIN, Math.ceil(textWidth(label) / 2 + 7)));
}

export function clampRadius(r: number, label: string): number {
  return Math.round(Math.min(NODE_R_MAX, Math.max(minRadius(label), r)));
}

/** A cell keeps its size, so a long label gets a smaller font instead. */
export function cellFontSize(label: string): number {
  if (!label) return FONT_SIZE;
  return Math.max(8, Math.min(FONT_SIZE, (CELL - 8) / (label.length * CHAR_W)));
}

export function centerOf(shape: SketchShape): { x: number; y: number } {
  return shape.kind === "node" ? { x: shape.x, y: shape.y } : { x: shape.x + CELL / 2, y: shape.y + CELL / 2 };
}

// ---------- edits ----------

export type ShapePatch = Partial<{ x: number; y: number; r: number; label: string; mark: boolean }>;

export function updateShape(sketch: Sketch, id: string, patch: ShapePatch): Sketch {
  return {
    ...sketch,
    shapes: sketch.shapes.map((s) => {
      if (s.id !== id) return s;
      const next = { ...s, ...patch } as SketchShape;
      // A node grows to fit a longer label.
      if (next.kind === "node") next.r = clampRadius(next.r, next.label);
      return next;
    }),
  };
}

export function updateEdge(sketch: Sketch, id: string, patch: Partial<Omit<SketchEdge, "id">>): Sketch {
  return { ...sketch, edges: sketch.edges.map((e) => (e.id === id ? { ...e, ...patch } : e)) };
}

/** Removes a shape with its lines, or a line. */
export function removeItem(sketch: Sketch, id: string): Sketch {
  return {
    shapes: sketch.shapes.filter((s) => s.id !== id),
    edges: sketch.edges.filter((e) => e.id !== id && e.from !== id && e.to !== id),
  };
}

/** Adds a line, unless the two ends are the same shape or already joined. */
export function connect(sketch: Sketch, from: string, to: string): { sketch: Sketch; edge: SketchEdge | null } {
  if (from === to) return { sketch, edge: null };
  if (sketch.edges.some((e) => (e.from === from && e.to === to) || (e.from === to && e.to === from))) {
    return { sketch, edge: null };
  }
  const edge: SketchEdge = { id: newId("e"), from, to, arrow: false };
  return { sketch: { ...sketch, edges: [...sketch.edges, edge] }, edge };
}

// ---------- array cells ----------

function cellAt(sketch: Sketch, x: number, y: number, except?: string): SketchCell | undefined {
  return sketch.shapes.find(
    (s): s is SketchCell => s.kind === "cell" && s.id !== except && Math.abs(s.x - x) < 1 && Math.abs(s.y - y) < 1,
  );
}

/**
 * Where a cell dropped with its top-left at (x, y) lands: flush against the nearest side of
 * another cell when it is close, so cells line up into an array, else where it was dropped.
 */
export function snapCell(sketch: Sketch, x: number, y: number, except?: string): { x: number; y: number } {
  const reach = CELL * 0.6;
  let best: { x: number; y: number; d: number } | null = null;
  for (const s of sketch.shapes) {
    if (s.kind !== "cell" || s.id === except) continue;
    for (const [dx, dy] of [[CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]]) {
      const sx = s.x + dx;
      const sy = s.y + dy;
      const d = Math.hypot(sx - x, sy - y);
      if (d <= reach && (!best || d < best.d) && !cellAt(sketch, sx, sy, except)) best = { x: sx, y: sy, d };
    }
  }
  return best ? { x: best.x, y: best.y } : { x: Math.round(x), y: Math.round(y) };
}

/** Adds a cell right after the given one, at the end of its row. */
export function appendCell(sketch: Sketch, afterId: string): { sketch: Sketch; cell: SketchCell | null } {
  const from = sketch.shapes.find((s): s is SketchCell => s.kind === "cell" && s.id === afterId);
  if (!from) return { sketch, cell: null };
  let x = from.x + CELL;
  while (cellAt(sketch, x, from.y)) x += CELL;
  const cell: SketchCell = { id: newId("c"), kind: "cell", x, y: from.y, label: "", mark: false };
  return { sketch: { ...sketch, shapes: [...sketch.shapes, cell] }, cell };
}

export function addNode(sketch: Sketch, x: number, y: number): { sketch: Sketch; node: SketchNode } {
  const node: SketchNode = { id: newId("n"), kind: "node", x: Math.round(x), y: Math.round(y), r: NODE_R, label: "", mark: false };
  return { sketch: { ...sketch, shapes: [...sketch.shapes, node] }, node };
}

export function addCell(sketch: Sketch, x: number, y: number): { sketch: Sketch; cell: SketchCell } {
  const at = snapCell(sketch, x - CELL / 2, y - CELL / 2);
  const cell: SketchCell = { id: newId("c"), kind: "cell", x: at.x, y: at.y, label: "", mark: false };
  return { sketch: { ...sketch, shapes: [...sketch.shapes, cell] }, cell };
}

// ---------- hit testing ----------

/** The top-most shape under a point. `slack` widens the target for fingers. */
export function shapeAt(sketch: Sketch, x: number, y: number, slack = 0): SketchShape | null {
  for (let i = sketch.shapes.length - 1; i >= 0; i--) {
    const s = sketch.shapes[i];
    if (s.kind === "node" ? Math.hypot(x - s.x, y - s.y) <= s.r + slack
      : x >= s.x - slack && x <= s.x + CELL + slack && y >= s.y - slack && y <= s.y + CELL + slack) return s;
  }
  return null;
}

function distanceToSegment(px: number, py: number, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len2));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

export function edgeAt(sketch: Sketch, x: number, y: number, slack = 6): SketchEdge | null {
  for (let i = sketch.edges.length - 1; i >= 0; i--) {
    const ends = edgeEnds(sketch, sketch.edges[i]);
    if (ends && distanceToSegment(x, y, ends.a, ends.b) <= slack) return sketch.edges[i];
  }
  return null;
}

// ---------- drawing ----------

/** Where the line from a shape's centre towards (tx, ty) leaves the shape. */
function boundaryPoint(shape: SketchShape, tx: number, ty: number): { x: number; y: number } {
  const c = centerOf(shape);
  const dx = tx - c.x;
  const dy = ty - c.y;
  if (dx === 0 && dy === 0) return c;
  if (shape.kind === "node") {
    const len = Math.hypot(dx, dy);
    return { x: c.x + (dx / len) * shape.r, y: c.y + (dy / len) * shape.r };
  }
  const half = CELL / 2;
  const t = half / Math.max(Math.abs(dx), Math.abs(dy));
  return { x: c.x + dx * t, y: c.y + dy * t };
}

/** A line's two ends, on the shapes' outlines; null when a shape is gone or they overlap. */
export function edgeEnds(sketch: Sketch, edge: SketchEdge): { a: { x: number; y: number }; b: { x: number; y: number } } | null {
  const from = sketch.shapes.find((s) => s.id === edge.from);
  const to = sketch.shapes.find((s) => s.id === edge.to);
  if (!from || !to) return null;
  const cf = centerOf(from);
  const ct = centerOf(to);
  const a = boundaryPoint(from, ct.x, ct.y);
  const b = boundaryPoint(to, cf.x, cf.y);
  // Overlapping shapes: the ends would cross over, so draw nothing.
  if ((b.x - a.x) * (ct.x - cf.x) + (b.y - a.y) * (ct.y - cf.y) <= 0) return null;
  return { a, b };
}

export function bounds(sketch: Sketch): { x: number; y: number; width: number; height: number } | null {
  if (sketch.shapes.length === 0) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of sketch.shapes) {
    const [x0, y0, x1, y1] = s.kind === "node" ? [s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r] : [s.x, s.y, s.x + CELL, s.y + CELL];
    minX = Math.min(minX, x0); minY = Math.min(minY, y0); maxX = Math.max(maxX, x1); maxY = Math.max(maxY, y1);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const n = (v: number) => Number(v.toFixed(2));
const ARROW_ID = "sketch-arrow";

/**
 * The drawing as SVG markup (no outer <svg>): one source for what the editor shows and for
 * the exported image, so the picture in the notes is exactly the one that was drawn.
 */
export function drawingMarkup(sketch: Sketch): string {
  const parts: string[] = [
    `<defs><marker id="${ARROW_ID}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${INK}"/></marker></defs>`,
  ];
  for (const e of sketch.edges) {
    const ends = edgeEnds(sketch, e);
    if (!ends) continue;
    parts.push(
      `<line x1="${n(ends.a.x)}" y1="${n(ends.a.y)}" x2="${n(ends.b.x)}" y2="${n(ends.b.y)}" stroke="${INK}" stroke-width="1.75" stroke-linecap="round"${e.arrow ? ` marker-end="url(#${ARROW_ID})"` : ""}/>`,
    );
  }
  for (const s of sketch.shapes) {
    const fill = s.mark ? MARK_FILL : "#FFFFFF";
    const stroke = s.mark ? MARK_STROKE : INK;
    const c = centerOf(s);
    if (s.kind === "node") {
      parts.push(`<circle cx="${n(s.x)}" cy="${n(s.y)}" r="${n(s.r)}" fill="${fill}" stroke="${stroke}" stroke-width="1.75"/>`);
    } else {
      parts.push(`<rect x="${n(s.x)}" y="${n(s.y)}" width="${CELL}" height="${CELL}" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="1.75"/>`);
    }
    if (s.label) {
      const size = s.kind === "node" ? FONT_SIZE : cellFontSize(s.label);
      parts.push(
        `<text x="${n(c.x)}" y="${n(c.y)}" text-anchor="middle" dominant-baseline="central" font-family="${esc(FONT)}" font-size="${n(size)}" font-weight="600" fill="${INK}">${esc(s.label)}</text>`,
      );
    }
  }
  return parts.join("");
}

/** A standalone SVG of the drawing, cropped to it with a margin, on white. */
export function exportSvg(sketch: Sketch): { svg: string; width: number; height: number } | null {
  const box = bounds(sketch);
  if (!box) return null;
  const width = Math.ceil(box.width + EXPORT_PAD * 2);
  const height = Math.ceil(box.height + EXPORT_PAD * 2);
  const x = n(box.x - EXPORT_PAD);
  const y = n(box.y - EXPORT_PAD);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${width} ${height}">` +
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#FFFFFF"/>` +
    drawingMarkup(sketch) +
    `</svg>`;
  return { svg, width, height };
}

// ---------- draft ----------

export const SKETCH_DRAFT_KEY = "ascent.sketch.draft.v1";

/** Reads a stored sketch, dropping anything that is not one (an old or broken draft). */
export function parseSketch(raw: string | null): Sketch {
  if (!raw) return EMPTY_SKETCH;
  try {
    const data = JSON.parse(raw) as Partial<Sketch>;
    const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
    const shapes = (Array.isArray(data.shapes) ? data.shapes : []).filter(
      (s): s is SketchShape =>
        !!s && typeof s.id === "string" && (s.kind === "node" || s.kind === "cell") && num(s.x) && num(s.y) &&
        typeof s.label === "string" && (s.kind === "cell" || num(s.r)),
    ).map((s) => ({ ...s, mark: !!s.mark }));
    const ids = new Set(shapes.map((s) => s.id));
    const edges = (Array.isArray(data.edges) ? data.edges : []).filter(
      (e): e is SketchEdge => !!e && typeof e.id === "string" && ids.has(e.from) && ids.has(e.to),
    ).map((e) => ({ ...e, arrow: !!e.arrow }));
    return { shapes, edges };
  } catch {
    return EMPTY_SKETCH;
  }
}
