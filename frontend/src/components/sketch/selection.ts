import type { Sketch, SketchEdge, SketchShape, SketchTable } from "@/lib/sketch";

/**
 * What is selected: shapes and lines by id, and for a single table the cell being edited
 * (-1 for none). Kept apart from the sketch, so Undo never changes what you are pointing at.
 */
export interface Selection {
  ids: string[];
  cell: number;
}

export const NOTHING: Selection = { ids: [], cell: -1 };

export const only = (id: string, cell = -1): Selection => ({ ids: [id], cell });
export const many = (ids: string[]): Selection => ({ ids, cell: -1 });

/** Adds or removes one item (Shift-click). */
export function toggle(sel: Selection, id: string): Selection {
  return many(sel.ids.includes(id) ? sel.ids.filter((i) => i !== id) : [...sel.ids, id]);
}

/** The selection resolved against the sketch: items that no longer exist drop out. */
export function resolve(sketch: Sketch, sel: Selection) {
  const set = new Set(sel.ids);
  const shapes: SketchShape[] = sketch.shapes.filter((s) => set.has(s.id));
  const edges: SketchEdge[] = sketch.edges.filter((e) => set.has(e.id));
  const single = shapes.length + edges.length === 1 ? shapes[0] ?? null : null;
  const table: SketchTable | null = single?.kind === "table" ? single : null;
  const cell = table && sel.cell >= 0 && sel.cell < table.cells.length ? sel.cell : -1;
  return { shapes, edges, single, table, cell, count: shapes.length + edges.length };
}

/** Drops ids that are gone (after Undo, Redo or a delete). */
export function prune(sketch: Sketch, sel: Selection): Selection {
  const alive = new Set([...sketch.shapes.map((s) => s.id), ...sketch.edges.map((e) => e.id)]);
  const ids = sel.ids.filter((id) => alive.has(id));
  return ids.length === sel.ids.length ? sel : { ids, cell: ids.length === 1 ? sel.cell : -1 };
}
