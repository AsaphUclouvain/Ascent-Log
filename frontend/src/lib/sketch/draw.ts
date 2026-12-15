/**
 * The drawing as SVG: one source for what the editor shows and for the exported image, so the
 * picture in the notes is exactly the one that was drawn.
 */
import {
  COLOR_KEYS, EDGE_FONT_SIZE, FONT_SIZE, INDEX_FONT_SIZE, INDEX_GAP, MUTED, PAPER,
  bounds, boxFontSize, cellSize, edgeEnds, edgeLabelAt, fillOf, strokeOf,
  type ArrowHead, type ColorKey, type Sketch, type SketchEdge, type SketchShape,
} from "./model";

const FONT = "Inter, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const STROKE_W = 1.75;
const EXPORT_PAD = 16;

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const n = (v: number) => Number(v.toFixed(2));

function text(x: number, y: number, label: string, size: number, fill: string, weight = 600, extra = ""): string {
  return `<text x="${n(x)}" y="${n(y)}" text-anchor="middle" dominant-baseline="central" font-family="${esc(FONT)}" font-size="${n(size)}" font-weight="${weight}" fill="${fill}"${extra}>${esc(label)}</text>`;
}

/** One arrowhead marker per colour, so a coloured line gets a head of its own colour. */
function markerId(color: ColorKey | undefined): string {
  return `sketch-arrow-${color ?? "ink"}`;
}

function markers(): string {
  const one = (color: ColorKey | undefined) =>
    `<marker id="${markerId(color)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${strokeOf(color)}"/></marker>`;
  return `<defs>${[undefined, ...COLOR_KEYS].map(one).join("")}</defs>`;
}

function headAttrs(head: ArrowHead, color: ColorKey | undefined): string {
  const url = `url(#${markerId(color)})`;
  const start = head === "start" || head === "both" ? ` marker-start="${url}"` : "";
  const end = head === "end" || head === "both" ? ` marker-end="${url}"` : "";
  return start + end;
}

function edgeMarkup(sketch: Sketch, e: SketchEdge): string {
  const ends = edgeEnds(sketch, e);
  if (!ends) return "";
  const stroke = strokeOf(e.color);
  const dash = e.dashed ? ` stroke-dasharray="6 5"` : "";
  let out = `<line x1="${n(ends.a.x)}" y1="${n(ends.a.y)}" x2="${n(ends.b.x)}" y2="${n(ends.b.y)}" stroke="${stroke}" stroke-width="${STROKE_W}" stroke-linecap="round"${dash}${headAttrs(e.head, e.color)}/>`;
  if (e.label) {
    const at = edgeLabelAt(ends);
    // A white halo keeps the weight readable where it crosses the dot grid or another line.
    out += text(at.x, at.y, e.label, EDGE_FONT_SIZE, stroke, 600, ` stroke="${PAPER}" stroke-width="3" paint-order="stroke"`);
  }
  return out;
}

function shapeMarkup(s: SketchShape, placeholders: boolean): string {
  const stroke = strokeOf(s.color);
  const fill = fillOf(s.color);
  switch (s.kind) {
    case "node":
      return `<circle cx="${n(s.x)}" cy="${n(s.y)}" r="${n(s.r)}" fill="${fill}" stroke="${stroke}" stroke-width="${STROKE_W}"/>`
        + (s.label ? text(s.x, s.y, s.label, FONT_SIZE, strokeOf(undefined)) : "");
    case "cell": {
      const side = cellSize(s);
      return `<rect x="${n(s.x)}" y="${n(s.y)}" width="${side}" height="${side}" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="${STROKE_W}"/>`
        + (s.label ? text(s.x + side / 2, s.y + side / 2, s.label, boxFontSize(s.label, side), strokeOf(undefined)) : "");
    }
    case "table": {
      const parts: string[] = [];
      const { x, y, size, rows, cols } = s;
      // Tinted cells first, then one grid of lines over them, so every border has one width.
      parts.push(`<rect x="${n(x)}" y="${n(y)}" width="${cols * size}" height="${rows * size}" fill="${fill}"/>`);
      s.tints.forEach((t, i) => {
        if (!t) return;
        parts.push(`<rect x="${n(x + (i % cols) * size)}" y="${n(y + Math.floor(i / cols) * size)}" width="${size}" height="${size}" fill="${fillOf(t)}"/>`);
      });
      const lines: string[] = [];
      for (let c = 1; c < cols; c++) lines.push(`M${n(x + c * size)},${n(y)}v${rows * size}`);
      for (let r = 1; r < rows; r++) lines.push(`M${n(x)},${n(y + r * size)}h${cols * size}`);
      if (lines.length) parts.push(`<path d="${lines.join("")}" stroke="${stroke}" stroke-width="1" fill="none"/>`);
      parts.push(`<rect x="${n(x)}" y="${n(y)}" width="${cols * size}" height="${rows * size}" rx="2" fill="none" stroke="${stroke}" stroke-width="${STROKE_W}"/>`);
      s.tints.forEach((t, i) => {
        if (!t) return;
        // A tinted cell also gets its colour's outline, the way a visualiser marks the current cell.
        parts.push(`<rect x="${n(x + (i % cols) * size + 1)}" y="${n(y + Math.floor(i / cols) * size + 1)}" width="${size - 2}" height="${size - 2}" fill="none" stroke="${strokeOf(t)}" stroke-width="1.5"/>`);
      });
      s.cells.forEach((label, i) => {
        if (label) parts.push(text(x + (i % cols) * size + size / 2, y + Math.floor(i / cols) * size + size / 2, label, boxFontSize(label, size), strokeOf(undefined)));
      });
      if (s.indices) {
        for (let c = 0; c < cols; c++) parts.push(text(x + c * size + size / 2, y - INDEX_GAP / 2, String(c), INDEX_FONT_SIZE, MUTED, 500));
        if (rows > 1) for (let r = 0; r < rows; r++) parts.push(text(x - INDEX_GAP / 2, y + r * size + size / 2, String(r), INDEX_FONT_SIZE, MUTED, 500));
      }
      return parts.join("");
    }
    case "text":
      if (s.label) return text(s.x, s.y, s.label, s.size, strokeOf(s.color));
      return placeholders ? text(s.x, s.y, "Text", s.size, MUTED, 500, ` opacity="0.6"`) : "";
  }
}

/**
 * The drawing as SVG markup (no outer <svg>). Lines go first, so shapes sit on top of them;
 * shapes follow in layer order. `placeholders` shows empty text boxes, for the editor only.
 */
export function drawingMarkup(sketch: Sketch, { placeholders = false } = {}): string {
  return markers() + sketch.edges.map((e) => edgeMarkup(sketch, e)).join("") + sketch.shapes.map((s) => shapeMarkup(s, placeholders)).join("");
}

/** A standalone SVG of the drawing, cropped to it with a margin, on white. */
export function exportSvg(sketch: Sketch): { svg: string; width: number; height: number } | null {
  const box = bounds(sketch);
  if (!box) return null;
  const width = Math.ceil(box.w + EXPORT_PAD * 2);
  const height = Math.ceil(box.h + EXPORT_PAD * 2);
  const x = n(box.x - EXPORT_PAD);
  const y = n(box.y - EXPORT_PAD);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${width} ${height}">` +
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${PAPER}"/>` +
    drawingMarkup(sketch) +
    `</svg>`;
  return { svg, width, height };
}
