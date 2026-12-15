import { setTableCell, updateEdges, updateShape, type Sketch } from "@/lib/sketch";
import { resolve, type Selection } from "./selection";

/**
 * Typing on the canvas, as in a spreadsheet: with one circle, square, text, line or table cell
 * selected, a key that types a character replaces its value and carries on in the value field.
 *
 * - `replace`: the key is a character; it becomes the whole value.
 * - `compose`: a dead key or an input method (é, ê, 你) starts; the value is cleared and the
 *   browser writes the composed character into the value field itself.
 * - `edit`: Enter or F2 opens the value field with the value kept, the cursor at its end.
 * - `null`: not typing. Shortcuts (Ctrl/Cmd+key, Delete, arrows, [ and ]) keep their meaning.
 */
export type KeyIntent = "replace" | "compose" | "edit" | null;

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  isComposing?: boolean;
}

/** Keys that are characters but already mean something on the canvas: send to back, bring to front. */
const SHORTCUT_CHARS = new Set(["[", "]"]);

export function keyIntent(e: KeyLike, onButton = false): KeyIntent {
  if (e.isComposing || e.key === "Dead" || e.key === "Process") return "compose";
  if (e.key === "F2") return "edit";
  // Enter and Space on a focused button press it.
  if (e.key === "Enter") return onButton ? null : "edit";
  if (Array.from(e.key).length !== 1) return null;
  // Ctrl+Alt is AltGr on Windows (@, #, € on a Belgian keyboard): a character, not a shortcut.
  if (e.metaKey || (e.ctrlKey && !e.altKey)) return null;
  if (SHORTCUT_CHARS.has(e.key)) return null;
  if (e.key === " " && onButton) return null;
  return "replace";
}

/** The value typing would change, or null when the selection has no single one. */
export function editValue(sketch: Sketch, sel: Selection): string | null {
  const { single, table, cell, edges, count } = resolve(sketch, sel);
  if (count !== 1) return null;
  if (table) return cell >= 0 ? table.cells[cell] : null;
  if (single) return single.kind === "table" ? null : single.label;
  return edges[0]?.label ?? "";
}

/** The sketch with the selected value set to `text`; unchanged when there is nothing to type into. */
export function writeValue(sketch: Sketch, sel: Selection, text: string): Sketch {
  if (editValue(sketch, sel) === null) return sketch;
  const { single, table, cell, edges } = resolve(sketch, sel);
  if (table) return setTableCell(sketch, table.id, cell, text);
  if (single) return updateShape(sketch, single.id, { label: text });
  return updateEdges(sketch, [edges[0].id], { label: text || undefined });
}
