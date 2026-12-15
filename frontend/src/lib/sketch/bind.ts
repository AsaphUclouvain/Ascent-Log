/**
 * Which shape a dragged line end joins. The end does not have to land exactly on a shape:
 * within JOIN_REACH of its outline it joins (a finger gets JOIN_REACH_TOUCH), so there is no
 * pixel hunting. Pure, so the editor and the tests share it.
 */
import { boxOf, type Point, type Sketch, type SketchShape } from "./model";

/** How far outside a shape's outline a dragged line end still joins it, in px. */
export const JOIN_REACH = 14;
/** The same for a finger, which covers more than it points at. */
export const JOIN_REACH_TOUCH = 22;

/** How far a point is from a shape's outline; 0 on or inside it. */
export function distanceToShape(shape: SketchShape, p: Point): number {
  if (shape.kind === "node") return Math.max(0, Math.hypot(p.x - shape.x, p.y - shape.y) - shape.r);
  const b = boxOf(shape);
  const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.w));
  const dy = Math.max(b.y - p.y, 0, p.y - (b.y + b.h));
  return Math.hypot(dx, dy);
}

/**
 * The shape a line end at `p` joins, or null to stay a free point. A shape under the point wins
 * (the top-most, as a click would pick it); otherwise the nearest within `reach`. Shapes in
 * `skip` (the line's other end, so a line never joins one shape to itself) are passed over.
 */
export function joinTargetAt(sketch: Sketch, p: Point, reach = JOIN_REACH, skip: (string | undefined)[] = []): SketchShape | null {
  let best: SketchShape | null = null;
  let bestD = Infinity;
  for (let i = sketch.shapes.length - 1; i >= 0; i--) {
    const s = sketch.shapes[i];
    if (skip.includes(s.id)) continue;
    const d = distanceToShape(s, p);
    if (d === 0) return s;
    if (d <= reach && d < bestD) { best = s; bestD = d; }
  }
  return best;
}
