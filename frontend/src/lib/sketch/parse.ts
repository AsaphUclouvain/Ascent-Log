/** Reading a stored sketch (the draft in this browser), from any version saved so far. */
import {
  ARROW_HEADS, CELL, CELL_MAX, CELL_MIN, COLORS, EDGE_LABEL_MAX, EMPTY_SKETCH, LABEL_MAX, TABLE_MAX, TEXT_MAX, TEXT_MIN, TEXT_SIZE,
  clamp, clampRadius,
  type ArrowHead, type ColorKey, type LineSide, type Sketch, type SketchEdge, type SketchShape,
} from "./model";

export const SKETCH_DRAFT_KEY = "ascent.sketch.draft.v1";

type Raw = Record<string, unknown>;

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const isColor = (v: unknown): v is ColorKey => typeof v === "string" && Object.prototype.hasOwnProperty.call(COLORS, v);

/**
 * The colour of a stored shape. Sketches saved before colours had `mark: true` for the one
 * highlight, which was orange, so that becomes orange. A key no longer in the palette (gray,
 * dropped in D84) reads as no colour.
 */
function colorOf(o: Raw): { color?: ColorKey } {
  if (isColor(o.color)) return { color: o.color };
  return o.mark === true ? { color: "orange" } : {};
}

function readShape(o: Raw): SketchShape | null {
  if (typeof o.id !== "string" || !isNum(o.x) || !isNum(o.y)) return null;
  const base = { id: o.id, x: o.x, y: o.y, ...colorOf(o) };
  switch (o.kind) {
    case "node": {
      if (!isNum(o.r)) return null;
      const label = str(o.label, LABEL_MAX);
      return { ...base, kind: "node", label, r: clampRadius(o.r, label) };
    }
    case "cell":
      return { ...base, kind: "cell", label: str(o.label, LABEL_MAX), ...(isNum(o.size) ? { size: clamp(o.size, CELL_MIN, CELL_MAX) } : {}) };
    case "table": {
      if (!isNum(o.rows) || !isNum(o.cols)) return null;
      const rows = clamp(Math.round(o.rows), 1, TABLE_MAX);
      const cols = clamp(Math.round(o.cols), 1, TABLE_MAX);
      const cells = Array.isArray(o.cells) ? o.cells : [];
      const tints = Array.isArray(o.tints) ? o.tints : [];
      return {
        ...base, kind: "table", rows, cols,
        size: isNum(o.size) ? clamp(o.size, CELL_MIN, CELL_MAX) : CELL,
        cells: Array.from({ length: rows * cols }, (_, i) => str(cells[i], LABEL_MAX)),
        tints: Array.from({ length: rows * cols }, (_, i) => (isColor(tints[i]) ? tints[i] : "")),
        indices: o.indices !== false,
      };
    }
    case "text":
      return { ...base, kind: "text", label: str(o.label, LABEL_MAX * 2), size: isNum(o.size) ? clamp(o.size, TEXT_MIN, TEXT_MAX) : TEXT_SIZE };
    default:
      return null;
  }
}

/** Sketches saved before arrowheads had a side had `arrow: true` for a head at the end. */
function headOf(o: Raw): ArrowHead {
  if (ARROW_HEADS.includes(o.head as ArrowHead)) return o.head as ArrowHead;
  return o.arrow === true ? "end" : "none";
}

/**
 * One end of a stored line: a shape that is still there, or a point. Null when it is neither
 * (the shape is gone, or the point is broken), which drops the line.
 */
function readEnd(o: Raw, side: LineSide, ids: Set<string>): Partial<SketchEdge> | null {
  const shape = o[side];
  if (typeof shape === "string") return ids.has(shape) ? { [side]: shape } : null;
  const p = o[`${side}Point`] as Raw | undefined;
  if (!p || typeof p !== "object" || !isNum(p.x) || !isNum(p.y)) return null;
  return { [`${side}Point`]: { x: p.x, y: p.y } };
}

function readEdge(o: Raw, ids: Set<string>): SketchEdge | null {
  if (typeof o.id !== "string") return null;
  const from = readEnd(o, "from", ids);
  const to = readEnd(o, "to", ids);
  if (!from || !to) return null;
  const label = str(o.label, EDGE_LABEL_MAX);
  return {
    id: o.id, ...from, ...to, head: headOf(o),
    ...(isColor(o.color) ? { color: o.color } : {}),
    ...(label ? { label } : {}),
    ...(o.dashed === true ? { dashed: true } : {}),
  };
}

const records = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter((o): o is Raw => !!o && typeof o === "object") : []);

/** Reads a stored sketch, dropping anything that is not one (a broken draft or a broken item). */
export function parseSketch(raw: string | null): Sketch {
  if (!raw) return EMPTY_SKETCH;
  try {
    const data = JSON.parse(raw) as Raw;
    if (!data || typeof data !== "object") return EMPTY_SKETCH;
    const shapes = records(data.shapes).map(readShape).filter((s): s is SketchShape => s !== null);
    const ids = new Set(shapes.map((s) => s.id));
    const edges = records(data.edges).map((e) => readEdge(e, ids)).filter((e): e is SketchEdge => e !== null);
    return { shapes, edges };
  } catch {
    return EMPTY_SKETCH;
  }
}
